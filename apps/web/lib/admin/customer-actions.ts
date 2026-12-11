"use server";

import { withTenant } from "@crackastore/db";
import { getAdminContext } from "../data/tenant";
import { normalisePkMobile } from "../phone";

/** Customer notes and blocking. The store comes from the signed-in membership; RLS scopes every query. */

export type CustomerResult = { ok: true; message: string } | { ok: false; error: string };

async function withProfile<T>(raw: string, fn: (phone: string, tenantId: string, actor: string) => Promise<T>): Promise<T | CustomerResult> {
  const phone = normalisePkMobile(String(raw ?? ""));
  if (!phone) return { ok: false, error: "That isn’t a Pakistani mobile number." };
  const { tenant, user } = await getAdminContext();
  return fn(phone, tenant.id, user.name);
}

/** Block (no more COD orders from this number) or unblock a customer. */
export async function setCustomerBlocked(rawPhone: string, blocked: boolean, reason?: string): Promise<CustomerResult> {
  return withProfile(rawPhone, (phone, tenantId, actor) =>
    withTenant(tenantId, async (tx) => {
      const why = (reason ?? "").trim().slice(0, 200) || null;
      await tx.customerProfile.upsert({
        where: { tenantId_phone: { tenantId, phone } },
        create: { tenantId, phone, blocked, blockReason: blocked ? why : null, blockedBy: blocked ? actor : null, blockedAt: blocked ? new Date() : null },
        update: { blocked, blockReason: blocked ? why : null, blockedBy: blocked ? actor : null, blockedAt: blocked ? new Date() : null },
      });
      return { ok: true as const, message: blocked ? `${phone} is blocked from placing orders.` : `${phone} can order again.` };
    }),
  ) as Promise<CustomerResult>;
}

export async function saveCustomerNote(rawPhone: string, note: string): Promise<CustomerResult> {
  const text = String(note ?? "").trim();
  if (text.length > 1000) return { ok: false, error: "Keep notes under 1,000 characters." };
  return withProfile(rawPhone, (phone, tenantId) =>
    withTenant(tenantId, async (tx) => {
      await tx.customerProfile.upsert({
        where: { tenantId_phone: { tenantId, phone } },
        create: { tenantId, phone, note: text || null },
        update: { note: text || null },
      });
      return { ok: true as const, message: "Note saved" };
    }),
  ) as Promise<CustomerResult>;
}
