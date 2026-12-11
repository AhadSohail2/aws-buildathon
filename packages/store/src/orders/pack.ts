import { withTenant } from "@crackastore/db";
import type { PackResult } from "../types";

/**
 * Merchant confirms a new order and marks it packed.
 * Does not book — callers that want to book must call bookParcelsForStore.
 */
export async function packOrder(tenantId: string, number: number): Promise<PackResult> {
  if (!Number.isInteger(number) || number <= 0) {
    throw new Error("Order not waiting for confirmation");
  }

  return withTenant(tenantId, async (tx) => {
    const o = await tx.order.findFirst({ where: { number, status: "pending" } });
    if (!o) throw new Error("Order not waiting for confirmation");
    if (!o.packed) {
      await tx.order.update({ where: { id: o.id }, data: { packed: true } });
      await tx.shipmentEvent.updateMany({
        where: { orderId: o.id, title: { startsWith: "Packed" } },
        data: { status: "done", at: new Date() },
      });
    }
    return { packed: true, autoBook: false };
  });
}
