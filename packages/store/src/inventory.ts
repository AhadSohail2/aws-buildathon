import type { Tx } from "@crackastore/db";

/**
 * Adjust product stock and write an inventory event inside the caller's
 * transaction. No side effects (no supply-chain notify) — safe for workers.
 */
export async function adjustStock(
  tx: Tx,
  input: {
    tenantId: string;
    productId: string;
    delta: number;
    reason: "cancelled" | "sold" | "received" | "correction" | "damaged" | "returned" | "imported";
    note?: string | null;
    actor?: string | null;
    orderNumber?: number | null;
  },
): Promise<number | null> {
  if (input.delta === 0) {
    const current = await tx.product.findFirst({
      where: { id: input.productId },
      select: { stock: true },
    });
    return current?.stock ?? null;
  }

  const updated = await tx.product.updateMany({
    where: { id: input.productId, tenantId: input.tenantId },
    data: { stock: { increment: input.delta } },
  });
  if (updated.count === 0) return null;

  const product = await tx.product.findFirstOrThrow({
    where: { id: input.productId },
    select: { stock: true },
  });

  await tx.inventoryEvent.create({
    data: {
      tenantId: input.tenantId,
      productId: input.productId,
      delta: input.delta,
      stockAfter: product.stock,
      reason: input.reason,
      note: input.note?.trim().slice(0, 300) || null,
      actor: input.actor ?? null,
      orderNumber: input.orderNumber ?? null,
    },
  });

  return product.stock;
}
