/**
 * Purchase orders. Choosing a quote creates a PO and a place_order
 * approval; the order goes to the supplier only after the owner approves.
 * Then: confirmed_by_supplier → shipped → received (stock goes up, and the
 * Store is told when the integration is on).
 */
import type { PurchaseOrderStatus, Tx } from "@crackastore/db";
import { db, notFound, SupplyError, type SupplyCtx } from "./context";
import { logEvent } from "./events";
import { flush, storeName, toOwner, type OutgoingMessage } from "./gateway";
import { approvalButtons, orderMessage, ownerApprovalPrompt } from "./messages";
import { formatRs } from "./money";
import { getSettings } from "./products";
import { productLabel, requestedBy } from "./rfq";
import { poStatusInput } from "./schemas";
import { pushStockReceived } from "./store";

const ACTIVE_PO: PurchaseOrderStatus[] = ["awaiting_approval", "approved", "sent", "confirmed_by_supplier", "shipped"];

async function nextPoNumber(tx: Tx) {
  const agg = await tx.purchaseOrder.aggregate({ _max: { number: true } });
  return (agg._max.number ?? 5000) + 1;
}

/** Choose a quote: creates a PO and a place_order approval. Messages no supplier. */
export async function requestOrderApproval(ctx: SupplyCtx, rfqId: string, quoteId: string) {
  const outbox: OutgoingMessage[] = [];
  const result = await db(ctx, async (tx) => {
    const rfq = await tx.rfq.findUnique({ where: { id: rfqId }, include: { product: true, orders: true } });
    if (!rfq) throw notFound("RFQ");
    if (!["collecting", "negotiating", "ready_for_decision"].includes(rfq.status)) {
      throw new SupplyError(`RFQ-${rfq.number} is ${rfq.status.replace(/_/g, " ")}; quotes can't be chosen now`, 409, "bad_state");
    }
    if (rfq.orders.some((o) => ACTIVE_PO.includes(o.status))) {
      throw new SupplyError(`RFQ-${rfq.number} already has an order in progress`, 409, "order_exists");
    }
    const quote = await tx.quote.findUnique({ where: { id: quoteId }, include: { supplier: true } });
    if (!quote || quote.rfqId !== rfqId) throw notFound("Quote");
    if (quote.unitPrice == null || quote.status === "declined") {
      throw new SupplyError("This reply has no price to order at", 409, "no_price");
    }
    const deliveryCost = quote.deliveryCost ?? 0;
    const total = quote.unitPrice * rfq.quantity + deliveryCost;
    const number = await nextPoNumber(tx);
    const po = await tx.purchaseOrder.create({
      data: {
        tenantId: ctx.merchantId,
        number,
        rfqId,
        supplierId: quote.supplierId,
        quoteId,
        unitPrice: quote.unitPrice,
        quantity: rfq.quantity,
        deliveryCost,
        total,
      },
    });
    const above = quote.unitPrice > rfq.maxPrice ? ` Above your max price (${formatRs(rfq.maxPrice)}).` : "";
    const summary =
      `Order PO-${number}: ${rfq.quantity} pcs ${productLabel(rfq.product, rfq.variant)} from ${quote.supplier.name} ` +
      `at ${formatRs(quote.unitPrice)} per piece, total ${formatRs(total)}` +
      `${quote.deliveryDays != null ? `, delivery in ${quote.deliveryDays} days` : ""}.${above}`;
    const approval = await tx.supplyApproval.create({
      data: { tenantId: ctx.merchantId, type: "place_order", refId: po.id, summary, requestedBy: requestedBy(ctx) },
    });
    await logEvent(tx, ctx, {
      kind: "order_requested",
      rfqId,
      orderId: po.id,
      supplierId: quote.supplierId,
      message: `Chose ${quote.supplier.name}; PO-${number} waiting for owner approval`,
      data: { approvalId: approval.id, total },
    });
    if (ctx.actor !== "owner") {
      const msg = await toOwner(tx, ctx, {
        text: ownerApprovalPrompt(summary),
        flow: "approval",
        refId: approval.id,
        buttons: approvalButtons(approval.id),
        requiresApproval: true,
      });
      if (msg) outbox.push(msg);
    }
    return { order: po, approval };
  });
  await flush(ctx, outbox);
  return result;
}

/** After approval: send the order to the supplier. */
export async function placeApprovedOrder(tx: Tx, ctx: SupplyCtx, orderId: string): Promise<OutgoingMessage[]> {
  const po = await tx.purchaseOrder.findUnique({
    where: { id: orderId },
    include: { supplier: true, rfq: { include: { product: true } } },
  });
  if (!po) throw notFound("Purchase order");
  if (po.status !== "awaiting_approval") {
    throw new SupplyError(`PO-${po.number} is ${po.status.replace(/_/g, " ")}`, 409, "bad_state");
  }
  if (po.rfq.status === "cancelled") throw new SupplyError(`RFQ-${po.rfq.number} was cancelled`, 409, "bad_state");
  const settings = await getSettings(tx, ctx.merchantId);
  const now = new Date();
  await tx.purchaseOrder.update({
    where: { id: orderId },
    data: { status: "sent", approvedBy: ctx.actorName ?? "owner", approvedAt: now, sentAt: now },
  });
  await tx.rfq.update({ where: { id: po.rfqId }, data: { status: "ordered" } });
  await tx.supplierProduct.upsert({
    where: { supplierId_productId: { supplierId: po.supplierId, productId: po.rfq.productId } },
    create: { tenantId: ctx.merchantId, supplierId: po.supplierId, productId: po.rfq.productId, lastPrice: po.unitPrice },
    update: { lastPrice: po.unitPrice },
  });
  await logEvent(tx, ctx, {
    kind: "order_sent",
    rfqId: po.rfqId,
    orderId,
    supplierId: po.supplierId,
    message: `PO-${po.number} approved and sent to ${po.supplier.name}`,
  });
  return [
    {
      to: po.supplier.phone,
      supplierId: po.supplierId,
      flow: "order",
      refId: orderId,
      text: orderMessage({
        lang: po.supplier.language,
        supplierName: po.supplier.name,
        storeName: await storeName(tx, ctx.merchantId),
        poNumber: po.number,
        quantity: po.quantity,
        product: po.rfq.product.name,
        variant: po.rfq.variant,
        unitPrice: po.unitPrice,
        total: po.total,
        address: settings.deliveryAddress,
        city: po.rfq.deliveryCity || settings.deliveryCity,
        neededBy: po.rfq.neededBy.toLocaleDateString("en-PK", { day: "numeric", month: "short", timeZone: "Asia/Karachi" }),
      }),
    },
  ];
}

export async function rejectOrder(tx: Tx, ctx: SupplyCtx, orderId: string) {
  const po = await tx.purchaseOrder.update({ where: { id: orderId }, data: { status: "cancelled" } });
  await logEvent(tx, ctx, { kind: "order_rejected", rfqId: po.rfqId, orderId, message: `Owner rejected PO-${po.number}` });
}

/** Supplier replied to an order message. "confirm" confirms it. */
export async function handleOrderReply(tx: Tx, ctx: SupplyCtx, orderId: string, text: string, confirmed: boolean) {
  const po = await tx.purchaseOrder.findUnique({ where: { id: orderId }, include: { supplier: true } });
  if (!po) return "order_not_found";
  if (confirmed && po.status === "sent") {
    await tx.purchaseOrder.update({ where: { id: orderId }, data: { status: "confirmed_by_supplier", confirmedAt: new Date() } });
    await logEvent(tx, ctx, {
      kind: "order_confirmed",
      rfqId: po.rfqId,
      orderId,
      supplierId: po.supplierId,
      message: `${po.supplier.name} confirmed PO-${po.number}`,
    });
    return "order_confirmed";
  }
  await logEvent(tx, ctx, {
    kind: "order_message",
    rfqId: po.rfqId,
    orderId,
    supplierId: po.supplierId,
    message: `${po.supplier.name} on PO-${po.number}: "${text}"`,
  });
  return "order_message";
}

const NEXT: Record<string, PurchaseOrderStatus[]> = {
  sent: ["confirmed_by_supplier", "shipped", "cancelled"],
  confirmed_by_supplier: ["shipped", "received", "cancelled"],
  shipped: ["received"],
};

export async function updateOrderStatus(ctx: SupplyCtx, orderId: string, input: unknown) {
  const { status } = poStatusInput.parse(input);
  const result = await db(ctx, async (tx) => {
    const po = await tx.purchaseOrder.findUnique({ where: { id: orderId }, include: { rfq: { include: { product: true } } } });
    if (!po) throw notFound("Purchase order");
    if (po.status === status) return { po, stock: null as null | { storeProductId: string | null; quantity: number; number: number; productId: string } };
    if (!(NEXT[po.status] ?? []).includes(status)) {
      throw new SupplyError(`PO-${po.number} can't go from ${po.status.replace(/_/g, " ")} to ${status.replace(/_/g, " ")}`, 409, "bad_transition");
    }
    const now = new Date();
    const updated = await tx.purchaseOrder.update({
      where: { id: orderId },
      data: {
        status,
        ...(status === "confirmed_by_supplier" ? { confirmedAt: now } : {}),
        ...(status === "shipped" ? { shippedAt: now } : {}),
        ...(status === "received" ? { receivedAt: now } : {}),
      },
    });
    let stock = null;
    if (status === "received") {
      await tx.supplyProduct.update({ where: { id: po.rfq.productId }, data: { stock: { increment: po.quantity } } });
      stock = { storeProductId: po.rfq.product.storeProductId, quantity: po.quantity, number: po.number, productId: po.rfq.productId };
    }
    await logEvent(tx, ctx, {
      kind: `order_${status}`,
      rfqId: po.rfqId,
      orderId,
      supplierId: po.supplierId,
      message: `PO-${po.number} marked ${status.replace(/_/g, " ")}${status === "received" ? `; stock +${po.quantity}` : ""}`,
    });
    return { po: updated, stock };
  });

  // Tell the Store (integration on, product linked). Never fails the update.
  if (result.stock?.storeProductId) {
    const settings = await db(ctx, (tx) => getSettings(tx, ctx.merchantId));
    if (settings.storeIntegration) {
      const pushed = await pushStockReceived(ctx, {
        storeProductId: result.stock.storeProductId,
        quantity: result.stock.quantity,
        reference: `PO-${result.stock.number}`,
      });
      await db(ctx, async (tx) => {
        if (pushed.ok) await tx.purchaseOrder.update({ where: { id: orderId }, data: { stockSyncedAt: new Date() } });
        await logEvent(tx, ctx, {
          kind: pushed.ok ? "store_stock_updated" : "store_stock_failed",
          orderId,
          rfqId: result.po.rfqId,
          message: pushed.ok ? `Store stock updated (+${result.stock!.quantity})` : `Could not update Store stock: ${pushed.error}`,
        });
      });
    }
  }
  return result.po;
}

export async function listPurchaseOrders(ctx: SupplyCtx, filter: { status?: PurchaseOrderStatus } = {}) {
  return db(ctx, (tx) =>
    tx.purchaseOrder.findMany({
      where: filter.status ? { status: filter.status } : {},
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        supplier: { select: { id: true, name: true, city: true, phone: true } },
        rfq: { select: { id: true, number: true, variant: true, neededBy: true, product: { select: { name: true } } } },
      },
    }),
  );
}
