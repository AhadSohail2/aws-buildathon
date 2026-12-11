"use server";

import { withTenant } from "@crackastore/db";
import { getAdminContext } from "../data/tenant";
import { parseRupees } from "../catalog/product-input";

/** COD ledger changes. The store comes from the signed-in membership; RLS scopes every query. */

export type CodResult = { ok: true; message: string } | { ok: false; error: string };

const rs = (paisa: number) => `Rs ${(paisa / 100).toLocaleString("en-US")}`;

/**
 * Record what actually reached the bank for a batch. Paid in full marks it
 * paid; anything less marks it a mismatch so it stays on the ledger.
 */
export async function recordPayout(batch: string, input: { amount: string; reference?: string; note?: string }): Promise<CodResult> {
  const amount = parseRupees(input.amount);
  if (amount === null || Number.isNaN(amount) || amount < 0) return { ok: false, error: "Enter the amount in rupees, e.g. 168900." };
  const reference = (input.reference ?? "").trim().slice(0, 80) || null;
  const note = (input.note ?? "").trim().slice(0, 500) || null;
  const { tenant } = await getAdminContext();
  return withTenant(tenant.id, async (tx) => {
    const b = await tx.settlementBatch.findFirst({ where: { batch: String(batch) } });
    if (!b) return { ok: false as const, error: "Batch not found" };
    if (amount > b.expected * 2) return { ok: false as const, error: `That’s far more than the ${rs(b.expected)} expected. Check the amount.` };
    const paid = amount >= b.expected;
    await tx.settlementBatch.update({
      where: { id: b.id },
      data: { remitted: amount, status: paid ? "paid" : "mismatch", paidAt: new Date(), reference, note, paysOn: paid ? null : b.paysOn },
    });
    return {
      ok: true as const,
      message: paid ? `${b.batch} marked paid (${rs(amount)}).` : `${b.batch} is short by ${rs(b.expected - amount)}. It stays on the ledger as a mismatch.`,
    };
  });
}

/** The courier paid everything expected. */
export async function markBatchPaid(batch: string): Promise<CodResult> {
  const { tenant } = await getAdminContext();
  return withTenant(tenant.id, async (tx) => {
    const b = await tx.settlementBatch.findFirst({ where: { batch: String(batch) } });
    if (!b) return { ok: false as const, error: "Batch not found" };
    await tx.settlementBatch.update({ where: { id: b.id }, data: { remitted: b.expected, status: "paid", paidAt: new Date(), paysOn: null } });
    return { ok: true as const, message: `${b.batch} marked paid in full (${rs(b.expected)}).` };
  });
}

/** The courier settled the shortfall (or the merchant wrote it off). */
export async function resolveDispute(batch: string, note?: string): Promise<CodResult> {
  const { tenant } = await getAdminContext();
  return withTenant(tenant.id, async (tx) => {
    const b = await tx.settlementBatch.findFirst({ where: { batch: String(batch) } });
    if (!b) return { ok: false as const, error: "Batch not found" };
    const r = await tx.dispute.updateMany({ where: { batchId: b.id, resolvedAt: null }, data: { resolvedAt: new Date() } });
    if (!r.count) return { ok: false as const, error: "No open dispute on this batch" };
    if (note?.trim()) await tx.settlementBatch.update({ where: { id: b.id }, data: { note: note.trim().slice(0, 500) } });
    return { ok: true as const, message: `Dispute on ${b.batch} resolved.` };
  });
}
