import "server-only";

import {
  ChatParticipantRole,
  MessageDirection,
  WhatsAppConnectionStatus,
  prisma,
  withTenant,
  type WhatsAppInstance,
} from "@crackastore/db";
import { createEvolutionClient } from "@/lib/evolution/client";
import { routeInbound } from "@/lib/gateway/gateway";
import { phoneFromRemoteJid, phonesMatch } from "@/lib/whatsapp/phone";
import { mapEvolutionStateToStatus } from "@/lib/whatsapp/status";
import { whatsappLog } from "@/lib/whatsapp/logger";

const STUB_REPLY = "Message received";

export type EvolutionWebhookPayload = {
  event?: string;
  instance?: string;
  data?: unknown;
  date_time?: string;
  sender?: string;
  destination?: string;
  server_url?: string;
};

export type WebhookHandleResult = {
  ok: boolean;
  event: string;
  instanceName?: string;
  action?: string;
  detail?: string;
};

/**
 * Webhooks arrive knowing only the Evolution instance name. Row-level
 * security hides instances until a store is set, so a database function
 * (whatsapp_instance_tenant, see the whatsapp migration) maps the name to its
 * store; everything after that runs inside withTenant().
 */
async function tenantForInstance(instanceName: string): Promise<string | null> {
  const rows = await prisma().$queryRaw<Array<{ tenant_id: string | null }>>`
    SELECT whatsapp_instance_tenant(${instanceName}) AS tenant_id`;
  return rows[0]?.tenant_id ?? null;
}

export async function handleEvolutionWebhook(
  payload: EvolutionWebhookPayload,
): Promise<WebhookHandleResult> {
  const event = normalizeEvent(payload.event);
  const instanceName = resolveInstanceName(payload);

  whatsappLog.info("webhook.received", {
    event,
    instanceName,
    hasData: payload.data !== undefined,
  });

  if (!instanceName) {
    whatsappLog.warn("webhook.missing_instance", { event });
    return { ok: false, event, detail: "Missing instance name" };
  }

  const tenantId = await tenantForInstance(instanceName);
  const instance = tenantId
    ? await withTenant(tenantId, (tx) =>
        tx.whatsAppInstance.findUnique({ where: { instanceName } }),
      )
    : null;

  if (!instance) {
    whatsappLog.warn("webhook.unknown_instance", { event, instanceName });
    return {
      ok: false,
      event,
      instanceName,
      detail: "Instance not found in database",
    };
  }

  switch (event) {
    case "QRCODE_UPDATED":
      return handleQrUpdated(instance, payload.data);
    case "CONNECTION_UPDATE":
      return handleConnectionUpdate(instance, payload.data);
    case "MESSAGES_UPSERT":
      return handleMessagesUpsert(instance, payload.data);
    default:
      whatsappLog.info("webhook.ignored_event", { event, instanceName });
      return { ok: true, event, instanceName, action: "ignored" };
  }
}

async function handleQrUpdated(
  instance: WhatsAppInstance,
  data: unknown,
): Promise<WebhookHandleResult> {
  const record = asRecord(data) ?? {};
  const qr = asRecord(record.qrcode) ?? record;
  const base64 = stripDataUrl(
    optionalString(qr.base64) ?? optionalString(record.base64),
  );

  await withTenant(instance.tenantId, (tx) =>
    tx.whatsAppInstance.update({
      where: { id: instance.id },
      data: {
        status: base64
          ? WhatsAppConnectionStatus.qr
          : WhatsAppConnectionStatus.connecting,
        qrCodeBase64: base64,
      },
    }),
  );

  whatsappLog.info("webhook.qr_updated", {
    instanceName: instance.instanceName,
    hasQr: Boolean(base64),
  });

  return {
    ok: true,
    event: "QRCODE_UPDATED",
    instanceName: instance.instanceName,
    action: "qr_saved",
  };
}

async function handleConnectionUpdate(
  instance: WhatsAppInstance,
  data: unknown,
): Promise<WebhookHandleResult> {
  const record = asRecord(data) ?? {};
  const state = String(
    record.state ?? record.status ?? record.connection ?? "close",
  );
  const status = mapEvolutionStateToStatus(state);
  const connectedPhone = extractConnectedPhone(record);

  await withTenant(instance.tenantId, (tx) =>
    tx.whatsAppInstance.update({
      where: { id: instance.id },
      data: {
        status,
        connectedPhone: connectedPhone ?? instance.connectedPhone,
        qrCodeBase64:
          status === WhatsAppConnectionStatus.open ? null : instance.qrCodeBase64,
        lastConnectedAt:
          status === WhatsAppConnectionStatus.open
            ? new Date()
            : instance.lastConnectedAt,
      },
    }),
  );

  whatsappLog.info("webhook.connection_update", {
    instanceName: instance.instanceName,
    state,
    status,
    connectedPhone,
  });

  return {
    ok: true,
    event: "CONNECTION_UPDATE",
    instanceName: instance.instanceName,
    action: `status:${status}`,
  };
}

async function handleMessagesUpsert(
  instance: WhatsAppInstance,
  data: unknown,
): Promise<WebhookHandleResult> {
  const messages = normalizeMessageList(data);
  let saved = 0;
  let replied = 0;

  for (const item of messages) {
    const result = await persistInboundOrOutbound(instance, item);
    if (result.saved) saved += 1;
    if (result.replied) replied += 1;
  }

  whatsappLog.info("webhook.messages_upsert", {
    instanceName: instance.instanceName,
    count: messages.length,
    saved,
    replied,
  });

  return {
    ok: true,
    event: "MESSAGES_UPSERT",
    instanceName: instance.instanceName,
    action: `saved:${saved},replied:${replied}`,
  };
}

async function persistInboundOrOutbound(
  instance: WhatsAppInstance,
  item: Record<string, unknown>,
): Promise<{ saved: boolean; replied: boolean }> {
  const key = asRecord(item.key) ?? {};
  const remoteJid = optionalString(key.remoteJid);
  if (!remoteJid) {
    whatsappLog.warn("webhook.message_missing_jid", {
      instanceName: instance.instanceName,
    });
    return { saved: false, replied: false };
  }

  if (remoteJid.endsWith("@g.us") || remoteJid === "status@broadcast") {
    return { saved: false, replied: false };
  }

  const fromMe = Boolean(key.fromMe);
  const evolutionMessageId = optionalString(key.id);
  const pushName = optionalString(item.pushName);
  const messageType =
    optionalString(item.messageType) ??
    inferMessageType(asRecord(item.message)) ??
    "unknown";
  const body = extractTextBody(asRecord(item.message));
  const sentAt = parseTimestamp(item.messageTimestamp);

  let phone: string;
  try {
    phone = phoneFromRemoteJid(remoteJid);
  } catch {
    whatsappLog.warn("webhook.invalid_phone", {
      instanceName: instance.instanceName,
      remoteJid,
    });
    return { saved: false, replied: false };
  }

  const participantRole = phonesMatch(phone, instance.adminPhone)
    ? ChatParticipantRole.admin
    : ChatParticipantRole.customer;

  const direction = fromMe
    ? MessageDirection.outbound
    : MessageDirection.inbound;
  const tenantId = instance.tenantId;

  const stored = await withTenant(tenantId, async (tx) => {
    const session = await tx.chatSession.upsert({
      where: {
        instanceId_remoteJid: {
          instanceId: instance.id,
          remoteJid,
        },
      },
      create: {
        tenantId,
        instanceId: instance.id,
        remoteJid,
        phone,
        participantRole,
        displayName: pushName,
        lastMessageAt: sentAt ?? new Date(),
      },
      update: {
        participantRole,
        displayName: pushName ?? undefined,
        lastMessageAt: sentAt ?? new Date(),
      },
    });

    if (evolutionMessageId) {
      const existing = await tx.message.findUnique({
        where: {
          tenantId_evolutionMessageId: {
            tenantId,
            evolutionMessageId,
          },
        },
      });
      if (existing) return null;
    }

    await tx.message.create({
      data: {
        sessionId: session.id,
        tenantId,
        direction,
        messageType,
        body,
        evolutionMessageId: evolutionMessageId ?? undefined,
        fromMe,
        rawPayload: item as object,
        sentAt: sentAt ?? new Date(),
      },
    });
    return session;
  });

  if (!stored) {
    return { saved: false, replied: false };
  }

  whatsappLog.info("webhook.message_saved", {
    instanceName: instance.instanceName,
    remoteJid,
    phone,
    participantRole,
    direction,
    messageType,
    evolutionMessageId,
    fromMe,
  });

  const isText =
    messageType === "conversation" ||
    messageType === "extendedTextMessage" ||
    messageType === "text" ||
    messageType === "buttonsResponseMessage" ||
    messageType === "listResponseMessage";

  // A reply on a chat another app last wrote to (a supplier answering a
  // quote request, the owner answering an approval) goes to that app.
  if (!fromMe && body && isText) {
    const routed = await routeInbound({
      tenantId,
      sessionId: stored.id,
      phone,
      text: body,
      messageId: evolutionMessageId,
      receivedAt: sentAt ?? new Date(),
    });
    if (routed) return { saved: true, replied: false };
  }

  // Stub auto-reply for inbound text only (AI comes later).
  if (!fromMe && body && isText && messageType !== "buttonsResponseMessage" && messageType !== "listResponseMessage") {
    try {
      await sendStubReply(instance, phone, stored.id);
      return { saved: true, replied: true };
    } catch (error) {
      whatsappLog.error("webhook.stub_reply_failed", {
        instanceName: instance.instanceName,
        phone,
        error: error instanceof Error ? error.message : String(error),
      });
      return { saved: true, replied: false };
    }
  }

  return { saved: true, replied: false };
}

async function sendStubReply(
  instance: WhatsAppInstance,
  phone: string,
  sessionId: string,
) {
  const client = createEvolutionClient();
  const result = await client.sendText(instance.instanceName, {
    number: phone,
    text: STUB_REPLY,
  });

  const evolutionMessageId = result.key?.id ?? null;
  const remoteJid = result.key?.remoteJid ?? `${phone}@s.whatsapp.net`;
  const tenantId = instance.tenantId;

  await withTenant(tenantId, async (tx) => {
    await tx.chatSession.update({
      where: { id: sessionId },
      data: { lastMessageAt: new Date() },
    });

    if (evolutionMessageId) {
      await tx.message.upsert({
        where: {
          tenantId_evolutionMessageId: {
            tenantId,
            evolutionMessageId,
          },
        },
        create: {
          sessionId,
          tenantId,
          direction: MessageDirection.outbound,
          messageType: "text",
          body: STUB_REPLY,
          evolutionMessageId,
          fromMe: true,
          rawPayload: result.raw as object,
          sentAt: new Date(),
        },
        update: {
          body: STUB_REPLY,
        },
      });
    } else {
      await tx.message.create({
        data: {
          sessionId,
          tenantId,
          direction: MessageDirection.outbound,
          messageType: "text",
          body: STUB_REPLY,
          fromMe: true,
          rawPayload: result.raw as object,
          sentAt: new Date(),
        },
      });
    }
  });

  whatsappLog.info("webhook.stub_reply_sent", {
    instanceName: instance.instanceName,
    phone,
    remoteJid,
    evolutionMessageId,
  });
}

function normalizeEvent(event: string | undefined): string {
  if (!event) return "UNKNOWN";
  return event.trim().toUpperCase().replace(/\./g, "_");
}

function resolveInstanceName(payload: EvolutionWebhookPayload): string | null {
  if (typeof payload.instance === "string" && payload.instance) {
    return payload.instance;
  }
  const data = asRecord(payload.data);
  if (typeof data?.instance === "string") return data.instance;
  if (typeof data?.instanceName === "string") return data.instanceName;
  return null;
}

function normalizeMessageList(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) {
    return data.filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === "object" && !Array.isArray(item),
    );
  }

  const record = asRecord(data);
  if (!record) return [];

  if (Array.isArray(record.messages)) {
    return normalizeMessageList(record.messages);
  }

  // Single message object with key
  if (record.key) return [record];
  return [record];
}

function extractTextBody(message: Record<string, unknown> | null): string | null {
  if (!message) return null;

  if (typeof message.conversation === "string") {
    return message.conversation;
  }

  const extended = asRecord(message.extendedTextMessage);
  if (typeof extended?.text === "string") {
    return extended.text;
  }

  const image = asRecord(message.imageMessage);
  if (typeof image?.caption === "string") {
    return image.caption;
  }

  const video = asRecord(message.videoMessage);
  if (typeof video?.caption === "string") {
    return video.caption;
  }

  const buttons = asRecord(message.buttonsResponseMessage);
  if (typeof buttons?.selectedDisplayText === "string") {
    return buttons.selectedDisplayText;
  }

  const list = asRecord(message.listResponseMessage);
  if (typeof list?.title === "string") {
    return list.title;
  }

  return null;
}

function inferMessageType(message: Record<string, unknown> | null): string | null {
  if (!message) return null;
  if ("conversation" in message) return "conversation";
  if ("extendedTextMessage" in message) return "extendedTextMessage";
  if ("imageMessage" in message) return "imageMessage";
  if ("audioMessage" in message) return "audioMessage";
  if ("videoMessage" in message) return "videoMessage";
  if ("documentMessage" in message) return "documentMessage";
  if ("stickerMessage" in message) return "stickerMessage";
  return null;
}

function extractConnectedPhone(record: Record<string, unknown>): string | null {
  const candidates = [
    record.wuid,
    record.owner,
    record.phone,
    record.number,
    asRecord(record.instance)?.ownerJid,
    asRecord(record.instance)?.wuid,
  ];

  for (const candidate of candidates) {
    if (typeof candidate !== "string" || !candidate) continue;
    try {
      return phoneFromRemoteJid(candidate);
    } catch {
      // try next
    }
  }
  return null;
}

function parseTimestamp(value: unknown): Date | null {
  if (typeof value === "number") {
    const ms = value > 1e12 ? value : value * 1000;
    return new Date(ms);
  }
  if (typeof value === "string" && value) {
    const asNumber = Number(value);
    if (Number.isFinite(asNumber)) {
      const ms = asNumber > 1e12 ? asNumber : asNumber * 1000;
      return new Date(ms);
    }
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return null;
}

function stripDataUrl(base64: string | null | undefined): string | null {
  if (!base64) return null;
  const marker = "base64,";
  const index = base64.indexOf(marker);
  return index >= 0 ? base64.slice(index + marker.length) : base64;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}
