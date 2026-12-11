import { withTenant, type Tx } from "@crackastore/db";
import { decryptSecret } from "@crackastore/db/crypto";
import { COURIER_NAMES, createAdapter, CourierError } from "@crackastore/couriers";
import { changeStock } from "../inventory";

export type CancelOrderResult = { ok: true } | { ok: false; error: string };

/**
 * Cancel an order: before booking it's local; once booked (not yet picked up)
 * the booking is cancelled with the courier first. Stock goes back either way.
 */
export async function cancelOrderInTx(
  tx: Tx,
  number: number,
  reason?: string | null,
): Promise<CancelOrderResult> {
  const o = await tx.order.findFirst({ where: { number }, include: { lines: true } });
  if (!o) return { ok: false, error: "Order not found" };
  if (o.status !== "pending" && o.status !== "booked") {
    return {
      ok: false,
      error: "The courier has the parcel. Ask them to return it, then mark it returned.",
    };
  }

  let note: string | null = null;
  if (o.status === "booked" && o.courier && o.trackingNo) {
    const acc = await tx.courierAccount.findFirst({
      where: { courier: o.courier, connected: true },
    });
    if (!acc?.keyCiphertext) {
      return { ok: false, error: `Reconnect ${COURIER_NAMES[o.courier]} to cancel this booking.` };
    }
    try {
      await createAdapter(o.courier).cancel(o.trackingNo, {
        apiKey: decryptSecret(acc.keyCiphertext),
        account: acc.secondValue ?? undefined,
      });
      note = `booking ${o.trackingNo} cancelled with ${COURIER_NAMES[o.courier]}`;
    } catch (e) {
      return {
        ok: false,
        error:
          e instanceof CourierError
            ? e.message
            : `${COURIER_NAMES[o.courier]} did not respond. Try again.`,
      };
    }
  }

  for (const l of o.lines) {
    if (!l.productId) continue;
    await changeStock(tx, {
      tenantId: o.tenantId,
      productId: l.productId,
      delta: l.qty,
      reason: "cancelled",
      orderNumber: o.number,
    });
    await tx.product.updateMany({
      where: { id: l.productId, sold30d: { gte: l.qty } },
      data: { sold30d: { decrement: l.qty } },
    });
  }

  await tx.order.update({
    where: { id: o.id },
    data: { status: "cancelled", packed: false, eta: null },
  });
  await tx.shipmentEvent.deleteMany({
    where: { orderId: o.id, status: { in: ["current", "upcoming"] } },
  });
  const position = await tx.shipmentEvent.count({ where: { orderId: o.id } });
  const reasonText = reason?.trim().slice(0, 500) || null;
  const eventNote = [note, reasonText ? `reason: ${reasonText}` : null].filter(Boolean).join("; ") || null;
  await tx.shipmentEvent.create({
    data: {
      tenantId: o.tenantId,
      orderId: o.id,
      position,
      title: "Cancelled by the store",
      at: new Date(),
      note: eventNote,
      status: "done",
    },
  });
  return { ok: true };
}

export async function cancelOrder(
  tenantId: string,
  number: number,
  reason: string,
): Promise<CancelOrderResult> {
  const text = String(reason ?? "").trim();
  if (!text) return { ok: false, error: "Give a reason for cancelling." };
  if (!Number.isInteger(number) || number <= 0) return { ok: false, error: "Order not found" };
  return withTenant(tenantId, (tx) => cancelOrderInTx(tx, number, text));
}
