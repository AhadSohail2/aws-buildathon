import { withTenant } from "@crackastore/db";

export type UnpackOrderResult = { ok: true } | { ok: false; error: string };

/** Move a packed pending order back to “to confirm”. */
export async function unpackOrder(tenantId: string, number: number): Promise<UnpackOrderResult> {
  if (!Number.isInteger(number) || number <= 0) return { ok: false, error: "Order not found" };

  return withTenant(tenantId, async (tx) => {
    const o = await tx.order.findFirst({ where: { number } });
    if (!o) return { ok: false as const, error: "Order not found" };
    if (o.status !== "pending" || !o.packed) {
      return { ok: false as const, error: "Only a packed order waiting to ship can move back to “To confirm”." };
    }
    await tx.order.update({ where: { id: o.id }, data: { packed: false } });
    await tx.shipmentEvent.updateMany({
      where: { orderId: o.id, title: { startsWith: "Packed" } },
      data: { status: "current", at: null },
    });
    return { ok: true as const };
  });
}
