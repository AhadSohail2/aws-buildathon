"use server";

import { withTenant, type Tx } from "@crackastore/db";
import { decryptSecret } from "@crackastore/db/crypto";
import { COURIER_NAMES, createAdapter, CourierError, type CourierId } from "@crackastore/couriers";
import { cancelPendingOrderInTx } from "@crackastore/store";
import { updateTag } from "next/cache";
import { changeStock } from "../catalog/inventory";
import { getAdminContext } from "../data/tenant";
import { LABEL_COLORS, type LabelColor, type OrderLabel } from "../data/types";
import { tags } from "../storefront/data";
import {
  STAGE_META,
  canMove,
  isOrderStage,
  parcelEventTitle,
  upcomingAfter,
  type OrderStage,
  type ParcelStage,
} from "../orders/status";
import { bookParcels, confirmOrder } from "./actions";

/**
 * Order changes from the admin. The tenant always comes from the signed-in
 * membership (getAdminContext), never from the request; RLS scopes every query.
 */

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const MAX_BULK = 200;

async function tenantTx<T>(fn: (tx: Tx, tenantId: string) => Promise<T>) {
  const { tenant } = await getAdminContext();
  return withTenant(tenant.id, (tx) => fn(tx, tenant.id));
}

const stageOfRow = (o: {
  status: string;
  packed: boolean;
  confirmationStatus?: string;
}): OrderStage => {
  if (o.status === "pending") {
    if (o.packed) return "packed";
    if (o.confirmationStatus === "confirmed") return "confirmed";
    if (o.confirmationStatus === "no_reply") return "no_reply";
    return "to_confirm";
  }
  return o.status as OrderStage;
};

const cleanNumbers = (numbers: number[]) => [...new Set(numbers.filter((n) => Number.isInteger(n) && n > 0))].slice(0, MAX_BULK);

// ------------------------------------------------------------ status

/**
 * Cancel an order: pending uses the shared store cancel (restock + confirmation
 * close). Booked parcels cancel with the courier first, then restock locally.
 */
async function cancelInTx(tx: Tx, number: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const o = await tx.order.findFirst({ where: { number }, include: { lines: true } });
  if (!o) return { ok: false, error: "Order not found" };
  if (o.status === "pending") {
    const r = await cancelPendingOrderInTx(tx, { number, cancelledBy: "store" });
    return r.ok ? { ok: true } : r;
  }
  if (o.status !== "booked") {
    return { ok: false, error: "The courier has the parcel. Ask them to return it, then mark it returned." };
  }

  let note: string | null = null;
  if (o.courier && o.trackingNo) {
    const acc = await tx.courierAccount.findFirst({ where: { courier: o.courier, connected: true } });
    if (!acc?.keyCiphertext) return { ok: false, error: `Reconnect ${COURIER_NAMES[o.courier]} to cancel this booking.` };
    try {
      await createAdapter(o.courier).cancel(o.trackingNo, { apiKey: decryptSecret(acc.keyCiphertext), account: acc.secondValue ?? undefined });
      note = `booking ${o.trackingNo} cancelled with ${COURIER_NAMES[o.courier]}`;
    } catch (e) {
      return { ok: false, error: e instanceof CourierError ? e.message : `${COURIER_NAMES[o.courier]} did not respond. Try again.` };
    }
  }
  for (const l of o.lines) {
    if (!l.productId) continue;
    await changeStock(tx, { tenantId: o.tenantId, productId: l.productId, delta: l.qty, reason: "cancelled", orderNumber: o.number });
    await tx.product.updateMany({ where: { id: l.productId, sold30d: { gte: l.qty } }, data: { sold30d: { decrement: l.qty } } });
  }
  await tx.order.update({
    where: { id: o.id },
    data: { status: "cancelled", packed: false, eta: null, confirmationStatus: "cancelled" },
  });
  await tx.shipmentEvent.deleteMany({ where: { orderId: o.id, status: { in: ["current", "upcoming"] } } });
  const position = await tx.shipmentEvent.count({ where: { orderId: o.id } });
  await tx.shipmentEvent.create({
    data: { tenantId: o.tenantId, orderId: o.id, position, title: "Cancelled by the store", at: new Date(), note, status: "done" },
  });
  const confirmation = await tx.orderConfirmation.findUnique({ where: { orderId: o.id } });
  if (confirmation && confirmation.status !== "cancelled") {
    await tx.orderConfirmation.update({
      where: { id: confirmation.id },
      data: {
        status: "cancelled",
        needsAttention: false,
        remindAt: null,
        noReplyAt: null,
        closedAt: new Date(),
      },
    });
    await tx.orderConfirmationEvent.create({
      data: {
        tenantId: o.tenantId,
        confirmationId: confirmation.id,
        type: "status_changed",
        note: "Store cancelled the order",
        meta: { from: confirmation.status, to: "cancelled" },
      },
    });
  }
  return { ok: true };
}

/** Manual courier-side update, for when sync is off or the courier is late reporting. */
async function setParcelStageInTx(tx: Tx, tenantId: string, orderId: string, courier: CourierId | null, to: Exclude<ParcelStage, "booked">) {
  const now = new Date();
  const terminal = to === "delivered" || to === "returned";
  await tx.shipmentEvent.deleteMany({ where: { orderId, status: "upcoming" } });
  await tx.shipmentEvent.updateMany({ where: { orderId, status: "current" }, data: { status: "done" } });
  let position = await tx.shipmentEvent.count({ where: { orderId } });
  await tx.shipmentEvent.createMany({
    data: [
      {
        tenantId, orderId, position: position++, title: parcelEventTitle(to, courier ? COURIER_NAMES[courier] : "the courier"),
        at: now, note: "updated by the store", status: terminal ? "done" : "current",
      },
      ...upcomingAfter(to).map((title) => ({ tenantId, orderId, position: position++, title, status: "upcoming" as const })),
    ],
  });
  await tx.order.update({ where: { id: orderId }, data: { status: to, ...(terminal ? { eta: null } : {}) } });
}

/** Move one order to another stage, following the allowed moves in lib/orders/status. */
export async function changeOrderStatus(number: number, to: OrderStage): Promise<ActionResult> {
  if (!Number.isInteger(number) || !isOrderStage(to)) return { ok: false, error: "Unknown status" };

  const current = await tenantTx((tx) =>
    tx.order.findFirst({ where: { number }, select: { status: true, packed: true, confirmationStatus: true } }),
  );
  if (!current) return { ok: false, error: "Order not found" };
  const from = stageOfRow(current);
  if (!canMove(from, to)) return { ok: false, error: `Can’t go from “${STAGE_META[from].label}” to “${STAGE_META[to].label}”.` };

  if (to === "packed") {
    const r = await confirmOrder(number);
    return { ok: true, message: r.booked ? `Packed and booked · ${r.booked}` : r.error ? `Packed. Not booked: ${r.error}` : "Packed. Book it from here or Dispatch." };
  }
  if (to === "booked") {
    const r = await bookParcels([number]);
    const booked = r.booked[0];
    return booked
      ? { ok: true, message: `Booked with ${COURIER_NAMES[booked.courier]} · ${booked.trackingNo}` }
      : { ok: false, error: r.failed[0]?.error ?? "Could not book" };
  }
  if (to === "cancelled") {
    const r = await tenantTx((tx) => cancelInTx(tx, number));
    if (!r.ok) return r;
    const { tenant } = await getAdminContext();
    updateTag(tags.products(tenant.id));
    return { ok: true, message: "Cancelled. Stock is back on the shelf." };
  }
  if (to === "to_confirm") {
    await tenantTx(async (tx) => {
      const o = await tx.order.findFirstOrThrow({ where: { number } });
      await tx.order.update({
        where: { id: o.id },
        data: { packed: false, confirmationStatus: "none" },
      });
      await tx.shipmentEvent.updateMany({ where: { orderId: o.id, title: { startsWith: "Packed" } }, data: { status: "current", at: null } });
    });
    return { ok: true, message: "Moved back to “To confirm”." };
  }
  if (to === "confirmed" || to === "no_reply") {
    const r = await tenantTx(async (tx) => {
      const o = await tx.order.findFirst({ where: { number } });
      if (!o) return { ok: false as const, error: "Order not found" };
      if (o.status !== "pending" || o.packed) {
        return { ok: false as const, error: "Only unpacked pending orders can change confirmation stage" };
      }
      await tx.order.update({
        where: { id: o.id },
        data: { confirmationStatus: to },
      });
      return { ok: true as const };
    });
    if (!r.ok) return r;
    return { ok: true, message: `Marked ${STAGE_META[to].label.toLowerCase()}.` };
  }

  await tenantTx(async (tx, tenantId) => {
    const o = await tx.order.findFirstOrThrow({ where: { number }, select: { id: true, courier: true } });
    await setParcelStageInTx(tx, tenantId, o.id, o.courier, to as Exclude<ParcelStage, "booked">);
  });
  return { ok: true, message: `Marked ${STAGE_META[to].label.toLowerCase()}.` };
}

// -------------------------------------------------------------- bulk

export type BulkOp = "pack" | "book" | "cancel";

export interface BulkResult {
  done: number[];
  skipped: Array<{ number: number; reason: string }>;
}

/** The common list actions, applied to each selected order that allows it. */
export async function bulkOrderAction(numbers: number[], op: BulkOp): Promise<BulkResult> {
  const list = cleanNumbers(numbers);
  const result: BulkResult = { done: [], skipped: [] };
  if (!list.length || !["pack", "book", "cancel"].includes(op)) return result;

  const rows = await tenantTx((tx) =>
    tx.order.findMany({
      where: { number: { in: list } },
      select: { number: true, status: true, packed: true, confirmationStatus: true },
    }),
  );
  const stageOf = new Map(rows.map((r) => [r.number, stageOfRow(r)]));
  const target: OrderStage = op === "pack" ? "packed" : op === "book" ? "booked" : "cancelled";
  const eligible: number[] = [];
  for (const n of list) {
    const from = stageOf.get(n);
    if (!from) result.skipped.push({ number: n, reason: "Not found" });
    else if (!canMove(from, target)) result.skipped.push({ number: n, reason: STAGE_META[from].label });
    else eligible.push(n);
  }

  if (op === "book") {
    const r = await bookParcels(eligible);
    result.done.push(...r.booked.map((b) => b.number));
    result.skipped.push(...r.failed.map((f) => ({ number: f.number, reason: f.error })));
    return result;
  }
  for (const n of eligible) {
    if (op === "pack") {
      await confirmOrder(n);
      result.done.push(n);
    } else {
      const r = await tenantTx((tx) => cancelInTx(tx, n));
      if (r.ok) result.done.push(n);
      else result.skipped.push({ number: n, reason: r.error });
    }
  }
  if (op === "cancel" && result.done.length) {
    const { tenant } = await getAdminContext();
    updateTag(tags.products(tenant.id));
  }
  return result;
}

// ------------------------------------------------------------ labels

const MAX_LABELS = 50;
const isLabelColor = (c: unknown): c is LabelColor => LABEL_COLORS.includes(c as LabelColor);

export async function createOrderLabel(name: string, color: LabelColor): Promise<{ ok: true; label: OrderLabel } | { ok: false; error: string }> {
  const clean = String(name ?? "").trim().replace(/\s+/g, " ");
  if (clean.length < 1 || clean.length > 30) return { ok: false, error: "Use 1–30 characters." };
  if (!isLabelColor(color)) return { ok: false, error: "Pick a colour." };
  return tenantTx(async (tx, tenantId) => {
    const existing = await tx.orderLabel.findFirst({ where: { name: { equals: clean, mode: "insensitive" } } });
    if (existing) return { ok: false as const, error: "You already have a label with that name." };
    if ((await tx.orderLabel.count()) >= MAX_LABELS) return { ok: false as const, error: `You can have up to ${MAX_LABELS} labels.` };
    const label = await tx.orderLabel.create({ data: { tenantId, name: clean, color }, select: { id: true, name: true, color: true } });
    return { ok: true as const, label };
  });
}

/** Delete a label everywhere; orders keep everything else. */
export async function deleteOrderLabel(id: string): Promise<ActionResult> {
  const deleted = await tenantTx((tx) => tx.orderLabel.deleteMany({ where: { id: String(id) } }));
  return deleted.count ? { ok: true } : { ok: false, error: "Label not found" };
}

/** Add (on) or remove (off) a label on one or more orders. */
export async function setOrderLabel(numbers: number[], labelId: string, on: boolean): Promise<ActionResult> {
  const list = cleanNumbers(numbers);
  if (!list.length) return { ok: false, error: "Select orders first" };
  return tenantTx(async (tx, tenantId) => {
    // RLS hides other stores' labels and orders, so a forged id matches nothing.
    const label = await tx.orderLabel.findFirst({ where: { id: String(labelId) }, select: { id: true, name: true } });
    if (!label) return { ok: false as const, error: "Label not found" };
    const orders = await tx.order.findMany({ where: { number: { in: list } }, select: { id: true } });
    if (on) {
      await tx.orderLabelLink.createMany({ data: orders.map((o) => ({ tenantId, orderId: o.id, labelId: label.id })), skipDuplicates: true });
    } else {
      await tx.orderLabelLink.deleteMany({ where: { labelId: label.id, orderId: { in: orders.map((o) => o.id) } } });
    }
    const n = orders.length;
    return { ok: true as const, message: `${on ? "Added" : "Removed"} “${label.name}” ${on ? "to" : "from"} ${n} order${n === 1 ? "" : "s"}.` };
  });
}

// ------------------------------------------------------------- notes

export async function saveOrderNote(number: number, note: string): Promise<ActionResult> {
  const text = String(note ?? "").trim();
  if (text.length > 1000) return { ok: false, error: "Keep notes under 1,000 characters." };
  const updated = await tenantTx((tx) => tx.order.updateMany({ where: { number }, data: { internalNote: text || null } }));
  return updated.count ? { ok: true, message: "Note saved" } : { ok: false, error: "Order not found" };
}
