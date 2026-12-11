/**
 * Connecting a store's WhatsApp number (Evolution instance, QR, admin phone)
 * and reading its chats. Used by the Store admin's WhatsApp page.
 */
import {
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

/** Latest messages across the store's chats, newest first. */
export async function listRecentMessages(
  tenantId: string,
  options?: { limit?: number; sessionId?: string },
): Promise<Array<Message & { session: Pick<ChatSession, "id" | "phone" | "participantRole" | "displayName"> }>> {
  const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);
  return withTenant(tenantId, (tx) =>
    tx.message.findMany({
      where: { tenantId, ...(options?.sessionId ? { sessionId: options.sessionId } : {}) },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: { session: { select: { id: true, phone: true, participantRole: true, displayName: true } } },
    }),
  );
}
