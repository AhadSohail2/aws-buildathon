/**
 * Connecting a store's WhatsApp number (Evolution instance, QR, admin phone)
 * and reading its chats. Used by the Store admin's WhatsApp page.
 */
import {
  ChatParticipantRole,
  withTenant,
  WhatsAppConnectionStatus,
  type ChatSession,
  type Message,
  type WhatsAppInstance,
} from "@crackastore/db";
import { createEvolutionClient, EvolutionApiError, getEvolutionConfig } from "./evolution/index";
import { getStoreInstance } from "./instance";
import { normalizePhone } from "./phone";
import { instanceNameForStore, mapEvolutionStateToStatus } from "./status";

export type ChatSessionRoleFilter = "all" | "customer" | "admin";

export type ChatSessionLastMessage = Pick<Message, "id" | "body" | "direction" | "messageType" | "createdAt">;

export type ChatSessionListItem = ChatSession & {
  lastMessage: ChatSessionLastMessage | null;
};

export type ChatSessionCounts = {
  all: number;
  customer: number;
  admin: number;
};

type SessionListOptions = {
  role?: ChatSessionRoleFilter;
  q?: string;
  take?: number;
  skip?: number;
};

type MessageListOptions = {
  limit?: number;
  sessionId?: string;
  /** Default newest-first (`desc`). Use `asc` for a chronological chat thread. */
  order?: "asc" | "desc";
};

function sessionSearchWhere(q?: string): { OR: Array<{ phone?: { contains: string }; displayName?: { contains: string; mode: "insensitive" } }> } | undefined {
  const trimmed = q?.trim();
  if (!trimmed) return undefined;
  const digits = trimmed.replace(/\D/g, "");
  const or: Array<{ phone?: { contains: string }; displayName?: { contains: string; mode: "insensitive" } }> = [
    { displayName: { contains: trimmed, mode: "insensitive" } },
  ];
  if (digits) or.push({ phone: { contains: digits } });
  return { OR: or };
}

function sessionRoleWhere(role?: ChatSessionRoleFilter) {
  if (!role || role === "all") return undefined;
  return {
    participantRole: role === "admin" ? ChatParticipantRole.admin : ChatParticipantRole.customer,
  };
}

// Every query runs inside withTenant(): the shared database's row-level
// security limits it to this store. Evolution HTTP calls stay outside the
// transactions so they never hold a database connection open.

function stripDataUrl(base64: string | null | undefined): string | null {
  if (!base64) return null;
  const marker = "base64,";
  const index = base64.indexOf(marker);
  return index >= 0 ? base64.slice(index + marker.length) : base64;
}

export async function createOrGetInstance(input: {
  tenantId: string;
  tenantSlug: string;
  adminPhone: string;
}): Promise<WhatsAppInstance> {
  const adminPhone = normalizePhone(input.adminPhone);
  const existing = await getStoreInstance(input.tenantId);
  if (existing) {
    if (existing.adminPhone !== adminPhone) {
      return withTenant(input.tenantId, (tx) =>
        tx.whatsAppInstance.update({
          where: { id: existing.id },
          data: { adminPhone },
        }),
      );
    }
    return existing;
  }

  const config = getEvolutionConfig();
  const client = createEvolutionClient();
  const instanceName = instanceNameForStore(input.tenantSlug);

  let created;
  try {
    created = await client.createInstance({
      instanceName,
      qrcode: true,
      webhookUrl: config.webhookUrl,
      webhookSecret: config.webhookSecret,
    });
  } catch (error) {
    const alreadyExists =
      error instanceof EvolutionApiError &&
      (error.status === 403 ||
        error.status === 409 ||
        /already|exist/i.test(error.message));

    if (!alreadyExists) {
      throw error;
    }

    // Instance may already exist in Evolution — re-attach webhook and fetch QR.
    await client.setWebhook(instanceName, {
      url: config.webhookUrl,
      webhookSecret: config.webhookSecret,
    });
    const qr = await client.connect(instanceName);
    created = {
      instanceName,
      instanceId: undefined,
      qrcode: {
        pairingCode: qr.pairingCode,
        code: qr.code,
        base64: qr.base64,
        count: qr.count,
      },
      raw: qr.raw,
    };
  }

  const qrCodeBase64 = stripDataUrl(created.qrcode?.base64 ?? null);

  return withTenant(input.tenantId, (tx) =>
    tx.whatsAppInstance.create({
      data: {
        tenantId: input.tenantId,
        instanceName: created.instanceName,
        evolutionInstanceId: created.instanceId,
        adminPhone,
        status: qrCodeBase64
          ? WhatsAppConnectionStatus.qr
          : WhatsAppConnectionStatus.created,
        qrCodeBase64,
      },
    }),
  );
}

export async function refreshConnection(tenantId: string): Promise<WhatsAppInstance> {
  const instance = await requireInstance(tenantId);
  const client = createEvolutionClient();
  const state = await client.connectionState(instance.instanceName);
  const status = mapEvolutionStateToStatus(state.state);

  return withTenant(tenantId, (tx) =>
    tx.whatsAppInstance.update({
      where: { id: instance.id },
      data: {
        status,
        lastConnectedAt:
          status === WhatsAppConnectionStatus.open ? new Date() : instance.lastConnectedAt,
        qrCodeBase64:
          status === WhatsAppConnectionStatus.open ? null : instance.qrCodeBase64,
      },
    }),
  );
}

export async function connectForQr(tenantId: string): Promise<WhatsAppInstance> {
  const instance = await requireInstance(tenantId);
  const client = createEvolutionClient();
  const config = getEvolutionConfig();

  // Relinking while open: drop the current Linked Device session first.
  if (instance.status === WhatsAppConnectionStatus.open) {
    try {
      await client.logout(instance.instanceName);
    } catch (error) {
      if (!(error instanceof EvolutionApiError && (error.status === 404 || error.status === 400))) {
        throw error;
      }
    }
  }

  await client.setWebhook(instance.instanceName, {
    url: config.webhookUrl,
    webhookSecret: config.webhookSecret,
  });

  const qr = await client.connect(instance.instanceName);
  const qrCodeBase64 = stripDataUrl(qr.base64 ?? null);

  return withTenant(tenantId, (tx) =>
    tx.whatsAppInstance.update({
      where: { id: instance.id },
      data: {
        status: qrCodeBase64
          ? WhatsAppConnectionStatus.qr
          : WhatsAppConnectionStatus.connecting,
        qrCodeBase64,
        connectedPhone: null,
      },
    }),
  );
}

/** Log out the Linked Device session so the store can scan a new QR later. */
export async function disconnectInstance(tenantId: string): Promise<WhatsAppInstance> {
  const instance = await requireInstance(tenantId);
  const client = createEvolutionClient();
  try {
    await client.logout(instance.instanceName);
  } catch (error) {
    // Already logged out is fine — still mark closed in our DB.
    if (!(error instanceof EvolutionApiError && (error.status === 404 || error.status === 400))) {
      throw error;
    }
  }

  return withTenant(tenantId, (tx) =>
    tx.whatsAppInstance.update({
      where: { id: instance.id },
      data: {
        status: WhatsAppConnectionStatus.close,
        qrCodeBase64: null,
        connectedPhone: null,
      },
    }),
  );
}

export async function updateAdminPhone(
  tenantId: string,
  adminPhone: string,
): Promise<WhatsAppInstance> {
  const instance = await requireInstance(tenantId);
  return withTenant(tenantId, (tx) =>
    tx.whatsAppInstance.update({
      where: { id: instance.id },
      data: { adminPhone: normalizePhone(adminPhone) },
    }),
  );
}

async function requireInstance(tenantId: string): Promise<WhatsAppInstance> {
  const instance = await getStoreInstance(tenantId);
  if (!instance) {
    throw new Error("WhatsApp instance not found. Create one first.");
  }
  return instance;
}

/** Latest messages across the store's chats. Default newest-first; pass `order: "asc"` for a thread view. */
export async function listRecentMessages(
  tenantId: string,
  options?: MessageListOptions,
): Promise<Array<Message & { session: Pick<ChatSession, "id" | "phone" | "participantRole" | "displayName"> }>> {
  const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);
  const order = options?.order ?? "desc";
  return withTenant(tenantId, (tx) =>
    tx.message.findMany({
      where: { tenantId, ...(options?.sessionId ? { sessionId: options.sessionId } : {}) },
      orderBy: { createdAt: order },
      take: limit,
      include: { session: { select: { id: true, phone: true, participantRole: true, displayName: true } } },
    }),
  );
}

/** Conversations for the store inbox, newest activity first. */
export async function listChatSessions(tenantId: string, options?: SessionListOptions): Promise<ChatSessionListItem[]> {
  const take = Math.min(Math.max(options?.take ?? 25, 1), 100);
  const skip = Math.max(options?.skip ?? 0, 0);
  const search = sessionSearchWhere(options?.q);
  const role = sessionRoleWhere(options?.role);

  const rows = await withTenant(tenantId, (tx) =>
    tx.chatSession.findMany({
      where: { tenantId, ...role, ...search },
      orderBy: [{ lastMessageAt: "desc" }, { createdAt: "desc" }],
      take,
      skip,
      include: {
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { id: true, body: true, direction: true, messageType: true, createdAt: true },
        },
      },
    }),
  );

  return rows.map(({ messages, ...session }) => ({
    ...session,
    lastMessage: messages[0] ?? null,
  }));
}

/** Tab counts for the WhatsApp chats inbox (respects search `q`). */
export async function countChatSessions(tenantId: string, options?: { q?: string }): Promise<ChatSessionCounts> {
  const search = sessionSearchWhere(options?.q);
  const groups = await withTenant(tenantId, (tx) =>
    tx.chatSession.groupBy({
      by: ["participantRole"],
      where: { tenantId, ...search },
      _count: { _all: true },
    }),
  );

  const counts: ChatSessionCounts = { all: 0, customer: 0, admin: 0 };
  for (const g of groups) {
    const n = g._count._all;
    counts.all += n;
    if (g.participantRole === ChatParticipantRole.admin) counts.admin = n;
    else counts.customer = n;
  }
  return counts;
}

/** One conversation header for the chat detail page. */
export async function getChatSession(tenantId: string, sessionId: string): Promise<ChatSession | null> {
  return withTenant(tenantId, (tx) =>
    tx.chatSession.findFirst({
      where: { id: sessionId, tenantId },
    }),
  );
}
