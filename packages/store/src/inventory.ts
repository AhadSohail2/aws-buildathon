import type { InventoryReason, Tx } from "@crackastore/db";

/**
 * Change a product's stock and record why, in the caller's transaction.
 * Every stock movement goes through here so the history adds up.
 * Returns the new stock, or null if the product doesn't exist (in this store).
 */
export async function changeStock(
  tx: Tx,
  input: {
    tenantId: string;
    productId: string;
    reason: InventoryReason;
    /** Exactly one of delta / set. */
    delta?: number;
    set?: number;
    note?: string | null;
    actor?: string | null;
    orderNumber?: number | null;
  },
): Promise<number | null> {
  const current = await tx.product.findFirst({
    where: { id: input.productId },
    select: { stock: true },
  });
  if (!current) return null;
  const delta = input.set !== undefined ? input.set - current.stock : (input.delta ?? 0);
  if (delta === 0) return current.stock;
  const updated = await tx.product.update({
    where: { id: input.productId },
    data: { stock: { increment: delta } },
    select: { stock: true },
  });
  await tx.inventoryEvent.create({
    data: {
      tenantId: input.tenantId,
      productId: input.productId,
      delta,
      stockAfter: updated.stock,
      reason: input.reason,
      note: input.note?.trim().slice(0, 300) || null,
      actor: input.actor ?? null,
      orderNumber: input.orderNumber ?? null,
    },
  });
  return updated.stock;
}

/** Delta-only stock change used by order cancel and confirmation. */
export async function adjustStock(
  tx: Tx,
  input: {
    tenantId: string;
    productId: string;
    delta: number;
    reason: InventoryReason;
    note?: string | null;
    actor?: string | null;
    orderNumber?: number | null;
  },
): Promise<number | null> {
  return changeStock(tx, input);
}
