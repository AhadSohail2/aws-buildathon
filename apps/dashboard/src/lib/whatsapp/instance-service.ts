import {
  prisma,
  WhatsAppConnectionStatus,
  type WhatsAppInstance,
} from "@wapas/database";
import { createEvolutionClient } from "@/lib/evolution/client";
import { getEvolutionConfig } from "@/lib/evolution/config";
import { EvolutionApiError } from "@/lib/evolution/types";
import { normalizePhone } from "@/lib/whatsapp/phone";
import {
  instanceNameForStore,
  mapEvolutionStateToStatus,
} from "@/lib/whatsapp/status";

function stripDataUrl(base64: string | null | undefined): string | null {
  if (!base64) return null;
  const marker = "base64,";
  const index = base64.indexOf(marker);
  return index >= 0 ? base64.slice(index + marker.length) : base64;
}

export async function getStoreInstance(storeId: string) {
  return prisma.whatsAppInstance.findUnique({
    where: { storeId },
  });
}

export async function createOrGetInstance(input: {
  storeId: string;
  storeSlug: string;
  adminPhone: string;
}): Promise<WhatsAppInstance> {
  const adminPhone = normalizePhone(input.adminPhone);
  const existing = await getStoreInstance(input.storeId);
  if (existing) {
    if (existing.adminPhone !== adminPhone) {
      return prisma.whatsAppInstance.update({
        where: { id: existing.id },
        data: { adminPhone },
      });
    }
    return existing;
  }

  const config = getEvolutionConfig();
  const client = createEvolutionClient();
  const instanceName = instanceNameForStore(input.storeSlug);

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

  return prisma.whatsAppInstance.create({
    data: {
      storeId: input.storeId,
      instanceName: created.instanceName,
      evolutionInstanceId: created.instanceId,
      adminPhone,
      status: qrCodeBase64
        ? WhatsAppConnectionStatus.qr
        : WhatsAppConnectionStatus.created,
      qrCodeBase64,
    },
  });
}

export async function refreshConnection(storeId: string): Promise<WhatsAppInstance> {
  const instance = await requireInstance(storeId);
  const client = createEvolutionClient();
  const state = await client.connectionState(instance.instanceName);
  const status = mapEvolutionStateToStatus(state.state);

  return prisma.whatsAppInstance.update({
    where: { id: instance.id },
    data: {
      status,
      lastConnectedAt:
        status === WhatsAppConnectionStatus.open ? new Date() : instance.lastConnectedAt,
      qrCodeBase64:
        status === WhatsAppConnectionStatus.open ? null : instance.qrCodeBase64,
    },
  });
}

export async function connectForQr(storeId: string): Promise<WhatsAppInstance> {
  const instance = await requireInstance(storeId);
  const client = createEvolutionClient();
  const config = getEvolutionConfig();

  await client.setWebhook(instance.instanceName, {
    url: config.webhookUrl,
    webhookSecret: config.webhookSecret,
  });

  const qr = await client.connect(instance.instanceName);
  const qrCodeBase64 = stripDataUrl(qr.base64 ?? null);

  return prisma.whatsAppInstance.update({
    where: { id: instance.id },
    data: {
      status: qrCodeBase64
        ? WhatsAppConnectionStatus.qr
        : WhatsAppConnectionStatus.connecting,
      qrCodeBase64,
    },
  });
}

export async function updateAdminPhone(
  storeId: string,
  adminPhone: string,
): Promise<WhatsAppInstance> {
  const instance = await requireInstance(storeId);
  return prisma.whatsAppInstance.update({
    where: { id: instance.id },
    data: { adminPhone: normalizePhone(adminPhone) },
  });
}

async function requireInstance(storeId: string): Promise<WhatsAppInstance> {
  const instance = await getStoreInstance(storeId);
  if (!instance) {
    throw new Error("WhatsApp instance not found. Create one first.");
  }
  return instance;
}
