import "server-only";

import type { Tx } from "@crackastore/db";
import { after } from "next/server";
import { notifySupplyLowStock } from "../integrations/internal";
import type { InventoryReason } from "../data/types";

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
  const current = await tx.product.findFirst({ where: { id: input.productId }, select: { stock: true, lowStockAt: true } });
  if (!current) return null;
  const delta = input.set !== undefined ? input.set - current.stock : (input.delta ?? 0);
  if (delta === 0) return current.stock;
  const updated = await tx.product.update({ where: { id: input.productId }, data: { stock: { increment: delta } }, select: { stock: true } });
  await tx.inventoryEvent.create({
    data: {
      tenantId: input.tenantId, productId: input.productId, delta, stockAfter: updated.stock, reason: input.reason,
      note: input.note?.trim().slice(0, 300) || null, actor: input.actor ?? null, orderNumber: input.orderNumber ?? null,
    },
  });
  // Crossing the low-stock line tells the Supply Chain app (after the response).
  if (current.stock > current.lowStockAt && updated.stock <= current.lowStockAt) {
    const event = { tenantId: input.tenantId, productId: input.productId, stock: updated.stock, lowStockAt: current.lowStockAt };
    try {
      after(() => notifySupplyLowStock(event));
    } catch {
      // Outside a request (scripts, tests): nothing to notify.
    }
  }
  return updated.stock;
}
