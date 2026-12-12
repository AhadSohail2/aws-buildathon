import { withTenant, type Tx } from "@crackastore/db";
import { adjustStock } from "../inventory";
import { closeConfirmationForOrderTx } from "./confirmation-internal";

export type CancelPendingResult =
  | { ok: true; orderId: string; number: number }
  | { ok: false; error: string };

export type CancelledBy = "customer" | "store";

/**
 * Cancel a pending (not yet courier-booked) order and restock its lines.
 * Booked parcels stay in the web admin path (courier cancel first).
 */
export async function cancelPendingOrderInTx(
  tx: Tx,
  input: {
    number?: number;
    orderId?: string;
    cancelledBy: CancelledBy;
    note?: string | null;
  },
): Promise<CancelPendingResult> {
  const where =
    input.orderId != null
      ? { id: input.orderId }
      : input.number != null
        ? { number: input.number }
        : null;
  if (!where) return { ok: false, error: "Order not found" };

  const o = await tx.order.findFirst({ where, include: { lines: true } });
  if (!o) return { ok: false, error: "Order not found" };
  if (o.status !== "pending") {
    return {
      ok: false,
      error:
        o.status === "booked"
          ? "Order is already booked with a courier"
          : o.status === "cancelled"
            ? "Order is already cancelled"
            : "Order can no longer be cancelled automatically",
    };
  }

  for (const line of o.lines) {
    if (!line.productId) continue;
    await adjustStock(tx, {
      tenantId: o.tenantId,
      productId: line.productId,
      delta: line.qty,
      reason: "cancelled",
      orderNumber: o.number,
      actor: input.cancelledBy === "customer" ? "customer" : "store",
      note: input.note ?? null,
    });
    await tx.product.updateMany({
      where: { id: line.productId, sold30d: { gte: line.qty } },
      data: { sold30d: { decrement: line.qty } },
    });
  }

  await tx.order.update({
    where: { id: o.id },
    data: {
      status: "cancelled",
      packed: false,
      eta: null,
      confirmationStatus: "cancelled",
    },
  });

  await tx.shipmentEvent.deleteMany({
    where: { orderId: o.id, status: { in: ["current", "upcoming"] } },
  });
  const position = await tx.shipmentEvent.count({ where: { orderId: o.id } });
  await tx.shipmentEvent.create({
    data: {
      tenantId: o.tenantId,
      orderId: o.id,
      position,
      title:
        input.cancelledBy === "customer"
          ? "Cancelled by the customer"
          : "Cancelled by the store",
      at: new Date(),
      note: input.note ?? null,
      status: "done",
    },
  });

  await closeConfirmationForOrderTx(tx, {
    orderId: o.id,
    status: "cancelled",
    note:
      input.cancelledBy === "customer"
        ? "Customer cancelled the order"
        : "Store cancelled the order",
  });

  return { ok: true, orderId: o.id, number: o.number };
}

export async function cancelPendingOrder(
  tenantId: string,
  input: {
    number?: number;
    orderId?: string;
    cancelledBy: CancelledBy;
    note?: string | null;
  },
): Promise<CancelPendingResult> {
  return withTenant(tenantId, (tx) => cancelPendingOrderInTx(tx, input));
}

export type CancelOrderResult = { ok: true } | { ok: false; error: string };

/**
 * Cancel a pending or booked order and restock. In-transit parcels stay until
 * they are marked returned.
 */
export async function cancelOrderInTx(
  tx: Tx,
  number: number,
  reason?: string | null,
): Promise<CancelOrderResult> {
  const o = await tx.order.findFirst({ where: { number }, select: { status: true } });
  if (!o) return { ok: false, error: "Order not found" };
  if (o.status === "pending") {
    const r = await cancelPendingOrderInTx(tx, {
      number,
      cancelledBy: "store",
      note: reason ?? null,
    });
    return r.ok ? { ok: true } : r;
  }
  if (o.status !== "booked") {
    return {
      ok: false,
      error: "The parcel is already in transit. Mark it returned once it comes back.",
    };
  }

  const full = await tx.order.findFirst({ where: { number }, include: { lines: true } });
  if (!full) return { ok: false, error: "Order not found" };
  const note = [full.trackingNo ? `booking ${full.trackingNo} cancelled` : null, reason?.trim() || null]
    .filter(Boolean)
    .join("; ");

  for (const line of full.lines) {
    if (!line.productId) continue;
    await adjustStock(tx, {
      tenantId: full.tenantId,
      productId: line.productId,
      delta: line.qty,
      reason: "cancelled",
      orderNumber: full.number,
      actor: "store",
      note: reason ?? null,
    });
    await tx.product.updateMany({
      where: { id: line.productId, sold30d: { gte: line.qty } },
      data: { sold30d: { decrement: line.qty } },
    });
  }

  await tx.order.update({
    where: { id: full.id },
    data: { status: "cancelled", packed: false, eta: null, confirmationStatus: "cancelled" },
  });
  await tx.shipmentEvent.deleteMany({
    where: { orderId: full.id, status: { in: ["current", "upcoming"] } },
  });
  const position = await tx.shipmentEvent.count({ where: { orderId: full.id } });
  await tx.shipmentEvent.create({
    data: {
      tenantId: full.tenantId,
      orderId: full.id,
      position,
      title: "Cancelled by the store",
      at: new Date(),
      note: note || null,
      status: "done",
    },
  });
  await closeConfirmationForOrderTx(tx, {
    orderId: full.id,
    status: "cancelled",
    note: "Store cancelled the order",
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
