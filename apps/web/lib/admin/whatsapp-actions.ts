"use server";

import {
  connectForQr,
  createOrGetInstance,
  disconnectInstance,
  EvolutionApiError,
  refreshConnection,
  updateAdminPhone,
} from "@crackastore/gateway";
import { revalidatePath } from "next/cache";
import { getAdminContext } from "../data/tenant";

/**
 * The store's WhatsApp number: create the Evolution instance, show its QR,
 * check the connection and set the admin phone. Messages themselves are
 * received and sent by the WhatsApp gateway (apps/whatsapp).
 */

export type WhatsAppResult = { ok: true; message?: string } | { ok: false; error: string };

const PHONE = /^\+?\d{10,15}$/;

function failure(e: unknown): WhatsAppResult {
  if (e instanceof EvolutionApiError) {
    return { ok: false, error: `WhatsApp service (Evolution) answered: ${e.message}` };
  }
  const msg = e instanceof Error ? e.message : "Something went wrong";
  if (/fetch failed|ECONNREFUSED|EVOLUTION_/i.test(msg)) {
    return { ok: false, error: "Can't reach the WhatsApp service (Evolution). Check EVOLUTION_API_URL and that it is running." };
  }
  return { ok: false, error: msg };
}

async function run(fn: (tenantId: string, slug: string) => Promise<string | undefined>, ownerOnly = true): Promise<WhatsAppResult> {
  try {
    const { tenant, role } = await getAdminContext();
    if (ownerOnly && role !== "owner") return { ok: false, error: "Only store owners can change the WhatsApp connection." };
    const message = await fn(tenant.id, tenant.slug);
    revalidatePath("/admin/whatsapp");
    return { ok: true, message };
  } catch (e) {
    return failure(e);
  }
}

const cleanPhone = (raw: string) => raw.replace(/[\s-]/g, "");

/** Create the store's WhatsApp instance (or reuse it) and get a QR code. */
export async function connectWhatsApp(adminPhone: string): Promise<WhatsAppResult> {
  const phone = cleanPhone(adminPhone);
  if (!PHONE.test(phone)) return { ok: false, error: "Enter your phone with country code, e.g. 923001234567." };
  return run(async (tenantId, slug) => {
    await createOrGetInstance({ tenantId, tenantSlug: slug, adminPhone: phone });
    return "Scan the QR code with WhatsApp on your phone.";
  });
}

/** A fresh QR code (they expire after about a minute). */
export async function newQrCode(): Promise<WhatsAppResult> {
  return run(async (tenantId) => {
    await connectForQr(tenantId);
    return undefined;
  });
}

/** Ask Evolution whether the number is connected. Any team member may check. */
export async function checkConnection(): Promise<WhatsAppResult> {
  return run(async (tenantId) => {
    await refreshConnection(tenantId);
    return undefined;
  }, false);
}

/** The owner's own number: approvals and admin commands come from it. */
export async function saveAdminPhone(adminPhone: string): Promise<WhatsAppResult> {
  const phone = cleanPhone(adminPhone);
  if (!PHONE.test(phone)) return { ok: false, error: "Enter your phone with country code, e.g. 923001234567." };
  return run(async (tenantId) => {
    await updateAdminPhone(tenantId, phone);
    return "Admin phone saved.";
  });
}

/** Log out the store WhatsApp from Linked Devices. */
export async function disconnectWhatsApp(): Promise<WhatsAppResult> {
  return run(async (tenantId) => {
    await disconnectInstance(tenantId);
    return "WhatsApp disconnected. Generate a QR code to link again.";
  });
}
