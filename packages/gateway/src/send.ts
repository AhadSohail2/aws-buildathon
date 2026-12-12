import {
  ChatParticipantRole,
  MessageDirection,
  withTenant,
  type Message,
} from "@crackastore/db";
import { createEvolutionClient, normalizeMediaPayload } from "./evolution/client";
import { getStoreInstance } from "./instance";
import { toWhatsAppNumber } from "./phone";

type StoreInstance = NonNullable<Awaited<ReturnType<typeof getStoreInstance>>>;

/**
 * Send a WhatsApp text through Evolution and persist the outbound row.
 * Agents and webhooks must use this — never call Evolution sendText directly.
 */
export async function sendTextMessage(input: {
  tenantId: string;
  to: string;
  text: string;
}): Promise<{ evolution: unknown; message: Message | null }> {
  const text = input.text.trim();
  if (!text) {
    throw new Error("Message text is required");
  }

  const instance = await requireInstance(input.tenantId);
  const number = toWhatsAppNumber(input.to);
  const client = createEvolutionClient();
  const evolution = await client.sendText(instance.instanceName, {
    number,
    text,
  });

  const message = await persistOutboundMessage({
    tenantId: input.tenantId,
    instance,
    number,
    remoteJid: evolution.key?.remoteJid,
    evolutionMessageId: evolution.key?.id ?? null,
    messageType: "text",
    body: text,
    raw: evolution.raw,
  });

  return { evolution: evolution.raw, message };
}

export type SendImageMessageInput = {
  tenantId: string;
  to: string;
  /**
   * Public HTTPS URL Evolution can fetch (preferred for Instagram drafts on S3).
   * Provide exactly one of `imageUrl` or `imageBase64`.
   */
  imageUrl?: string;
  /**
   * Raw base64 or a `data:image/...;base64,...` string (for private /media bytes).
   * Provide exactly one of `imageUrl` or `imageBase64`.
   */
  imageBase64?: string;
  /** Caption shown under the image. Optional. */
  caption?: string;
  /** Defaults from the URL extension or `image/jpeg`. */
  mimetype?: string;
  fileName?: string;
};

/**
 * Send a WhatsApp image through Evolution and persist the outbound row.
 * Agents must use this — never call Evolution sendMedia directly.
 */
export async function sendImageMessage(
  input: SendImageMessageInput,
): Promise<{ evolution: unknown; message: Message | null }> {
  const media = resolveImageMedia(input);
  const caption = input.caption?.trim() || undefined;
  const mimetype = input.mimetype?.trim() || inferImageMime(media.source, media.kind);
  const fileName = input.fileName?.trim() || defaultImageFileName(mimetype);

  const instance = await requireInstance(input.tenantId);
  const number = toWhatsAppNumber(input.to);
  const client = createEvolutionClient();
  const evolution = await client.sendMedia(instance.instanceName, {
    number,
    mediatype: "image",
    media: media.payload,
    mimetype,
    fileName,
    caption,
  });

  const message = await persistOutboundMessage({
    tenantId: input.tenantId,
    instance,
    number,
    remoteJid: evolution.key?.remoteJid,
    evolutionMessageId: evolution.key?.id ?? null,
    messageType: "image",
    body: caption ?? null,
    raw: evolution.raw,
  });

  return { evolution: evolution.raw, message };
}

async function requireInstance(tenantId: string): Promise<StoreInstance> {
  const instance = await getStoreInstance(tenantId);
  if (!instance) {
    throw new Error("WhatsApp instance not found. Create one first.");
  }
  return instance;
}

function resolveImageMedia(input: SendImageMessageInput): {
  kind: "url" | "base64";
  source: string;
  payload: string;
} {
  const url = input.imageUrl?.trim() ?? "";
  const base64 = input.imageBase64?.trim() ?? "";
  if (url && base64) {
    throw new Error("Provide either imageUrl or imageBase64, not both");
  }
  if (!url && !base64) {
    throw new Error("imageUrl or imageBase64 is required");
  }
  if (url) {
    if (!/^https?:\/\//i.test(url)) {
      throw new Error("imageUrl must be an absolute http(s) URL");
    }
    return { kind: "url", source: url, payload: url };
  }
  const payload = normalizeMediaPayload(base64);
  if (!payload) {
    throw new Error("imageBase64 is empty");
  }
  return { kind: "base64", source: base64, payload };
}

function inferImageMime(source: string, kind: "url" | "base64"): string {
  if (kind === "base64") {
    const dataUrl = /^data:([^;]+);base64,/i.exec(source.trim());
    if (dataUrl?.[1]) return dataUrl[1].toLowerCase();
    return "image/jpeg";
  }
  const path = source.split("?")[0]?.toLowerCase() ?? "";
  if (path.endsWith(".png")) return "image/png";
  if (path.endsWith(".webp")) return "image/webp";
  if (path.endsWith(".gif")) return "image/gif";
  if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
  return "image/jpeg";
}

function defaultImageFileName(mimetype: string): string {
  if (mimetype === "image/png") return "image.png";
  if (mimetype === "image/webp") return "image.webp";
  if (mimetype === "image/gif") return "image.gif";
  return "image.jpg";
}

async function persistOutboundMessage(input: {
  tenantId: string;
  instance: StoreInstance;
  number: string;
  remoteJid?: string | null;
  evolutionMessageId: string | null;
  messageType: string;
  body: string | null;
  raw: unknown;
}): Promise<Message | null> {
  const remoteJid = input.remoteJid ?? `${input.number}@s.whatsapp.net`;
  const { tenantId, instance, number, evolutionMessageId, messageType, body, raw } = input;

  return withTenant(tenantId, async (tx) => {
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
        phone: number,
        participantRole:
          number === instance.adminPhone
            ? ChatParticipantRole.admin
            : ChatParticipantRole.customer,
        lastMessageAt: new Date(),
      },
      update: {
        lastMessageAt: new Date(),
      },
    });

    if (evolutionMessageId) {
      return tx.message.upsert({
        where: {
          tenantId_evolutionMessageId: {
            tenantId,
            evolutionMessageId,
          },
        },
        create: {
          sessionId: session.id,
          tenantId,
          direction: MessageDirection.outbound,
          messageType,
          body,
          evolutionMessageId,
          fromMe: true,
          rawPayload: raw as object,
          sentAt: new Date(),
        },
        update: {
          body,
          messageType,
          rawPayload: raw as object,
        },
      });
    }

    return tx.message.create({
      data: {
        sessionId: session.id,
        tenantId,
        direction: MessageDirection.outbound,
        messageType,
        body,
        fromMe: true,
        rawPayload: raw as object,
        sentAt: new Date(),
      },
    });
  });
}
