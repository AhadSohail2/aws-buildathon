"use server";

import { withTenant } from "@crackastore/db";
import { updateTag } from "next/cache";
import { getAdminContext } from "../data/tenant";
import { tags } from "../storefront/data";

/** Merchant bank account shown at checkout. Owners only; RLS scopes the row. */

export interface PayoutState {
  errors?: Partial<Record<"bankName" | "accountTitle" | "iban" | "form", string>>;
  saved?: boolean;
}

/** Pakistani IBAN: PK + 2 check digits + 4-letter bank code + 16 digits (24 characters). */
export async function normaliseIban(raw: string): Promise<string | null> {
  const iban = raw.replace(/\s+/g, "").toUpperCase();
  if (!/^PK\d{2}[A-Z]{4}\d{16}$/.test(iban)) return null;
  // ISO 13616 mod-97 check.
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  const digits = rearranged.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rem = 0;
  for (const d of digits) rem = (rem * 10 + Number(d)) % 97;
  return rem === 1 ? iban : null;
}

export async function savePayoutAccount(_prev: PayoutState, form: FormData): Promise<PayoutState> {
  const { tenant, role } = await getAdminContext();
  if (role !== "owner") return { errors: { form: "Only store owners can change where payouts go." } };

  const bankName = String(form.get("bankName") ?? "").trim().slice(0, 80);
  const accountTitle = String(form.get("accountTitle") ?? "").trim().slice(0, 120);
  const ibanRaw = String(form.get("iban") ?? "").trim();
  const keepIban = form.get("keepIban") === "1";
  const errors: NonNullable<PayoutState["errors"]> = {};
  if (!bankName) errors.bankName = "Which bank is the account with?";
  if (accountTitle.length < 2) errors.accountTitle = "Enter the account title exactly as the bank shows it.";
  const iban = keepIban && !ibanRaw ? undefined : await normaliseIban(ibanRaw);
  if (iban === null) errors.iban = "Enter a valid Pakistani IBAN, e.g. PK36 SCBL 0000 0011 2345 6702.";
  if (Object.keys(errors).length) return { errors };

  await withTenant(tenant.id, (tx) =>
    tx.paymentSettings.upsert({
      where: { tenantId: tenant.id },
      create: { tenantId: tenant.id, bankName, accountTitle, iban: iban ?? null },
      update: { bankName, accountTitle, ...(iban ? { iban } : {}) },
    }),
  );
  updateTag(tags.store(tenant.id));
  return { saved: true };
}
