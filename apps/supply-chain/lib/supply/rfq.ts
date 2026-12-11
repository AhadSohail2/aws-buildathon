/**
 * RFQs: a draft and a send_rfq approval are created first; nothing goes to
 * suppliers until the owner approves (see approvals.ts). After that, one
 * quote request per supplier, then collecting → negotiating →
 * ready_for_decision when everyone has answered or the deadline passes.
 */
import { appUrl } from "@crackastore/auth/urls";
import { prisma, type RfqCreatedBy, type RfqStatus, type RfqSupplierStatus, type Tx } from "@crackastore/db";
import { buildComparison, type ComparisonEntry } from "./compare";
import { db, notFound, SupplyError, type SupplyCtx } from "./context";
import { logEvent } from "./events";
import { flush, storeName, toOwner, type OutgoingMessage } from "./gateway";
import { approvalButtons, ownerApprovalPrompt, quoteRequest } from "./messages";
import { formatRs, toPaisa } from "./money";
import { getSettings, resolveProduct } from "./products";
import { cancelRfqInput, rfqDraftInput } from "./schemas";

export const OPEN_STATUSES: RfqStatus[] = ["sent", "collecting", "negotiating"];
const DONE_SUPPLIER: RfqSupplierStatus[] = ["final", "declined", "no_reply", "flagged"];

export function requestedBy(ctx: SupplyCtx) {
  return ctx.actor;
}

function dateLabel(d: Date) {
  return d.toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi" });
}

export function productLabel(p: { name: string }, variant: string) {
  return variant ? `${p.name} (${variant})` : p.name;
}

async function nextRfqNumber(tx: Tx) {
  const agg = await tx.rfq.aggregate({ _max: { number: true } });
  return (agg._max.number ?? 1000) + 1;
}

/**
 * Create an RFQ draft and its send_rfq approval. Messages nobody: when an
 * agent or a low-stock event asked, the owner gets Approve/Reject buttons.
 */
export async function createRfqDraft(ctx: SupplyCtx, input: unknown, opts: { createdBy?: RfqCreatedBy } = {}) {
  const v = rfqDraftInput.parse(input);
  const createdBy: RfqCreatedBy = opts.createdBy ?? (ctx.actor === "agent" ? "agent" : "owner");
  const outbox: OutgoingMessage[] = [];

  const result = await db(ctx, async (tx) => {
    const product = await resolveProduct(tx, ctx, v.productId);
    const settings = await getSettings(tx, ctx.merchantId);

    let supplierIds = v.supplierIds ?? [];
    if (supplierIds.length > 0) {
      const found = await tx.supplier.findMany({ where: { id: { in: supplierIds } }, select: { id: true } });
      const missing = supplierIds.filter((id) => !found.some((f) => f.id === id));
      if (missing.length) throw new SupplyError(`Unknown supplier: ${missing.join(", ")}`, 404, "not_found");
    } else {
      const linked = await tx.supplierProduct.findMany({ where: { productId: product.id }, select: { supplierId: true } });
      supplierIds = linked.map((l) => l.supplierId);
      if (supplierIds.length === 0) supplierIds = (await tx.supplier.findMany({ select: { id: true } })).map((s) => s.id);
    }
    supplierIds = [...new Set(supplierIds)];
    if (supplierIds.length === 0) throw new SupplyError("Add at least one supplier first", 409, "no_suppliers");

    const number = await nextRfqNumber(tx);
    const variant = v.variant ?? product.variant;
    const rfq = await tx.rfq.create({
      data: {
        tenantId: ctx.merchantId,
        number,
        productId: product.id,
        variant,
        quantity: v.quantity,
        neededBy: v.neededBy,
        targetPrice: toPaisa(v.targetPrice),
        maxPrice: toPaisa(v.maxPrice),
        maxRounds: v.maxRounds,
        status: "awaiting_approval",
        deliveryCity: v.deliveryCity ?? settings.deliveryCity,
        createdBy,
        isDemo: product.isDemo,
      },
    });
    await tx.rfqSupplier.createMany({
      data: supplierIds.map((supplierId) => ({ tenantId: ctx.merchantId, rfqId: rfq.id, supplierId })),
    });

    const summary =
      `Draft ready: RFQ-${number}, ${v.quantity} pcs ${productLabel(product, variant)}, ` +
      `${supplierIds.length} supplier${supplierIds.length === 1 ? "" : "s"}, target ${formatRs(rfq.targetPrice)}, ` +
      `max ${formatRs(rfq.maxPrice)}, needed by ${dateLabel(v.neededBy)}.`;
    const approval = await tx.supplyApproval.create({
      data: { tenantId: ctx.merchantId, type: "send_rfq", refId: rfq.id, summary, requestedBy: requestedBy(ctx) },
    });
    await logEvent(tx, ctx, {
      kind: "rfq_created",
      rfqId: rfq.id,
      message: `RFQ-${number} drafted${createdBy === "low_stock" ? " from a low-stock alert" : createdBy === "agent" ? " by an AI agent" : ""}; waiting for owner approval`,
      data: { quantity: v.quantity, suppliers: supplierIds.length, approvalId: approval.id },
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
    return { rfq, approval };
  });

  await flush(ctx, outbox);
  return result;
}

/** After approval: one quote request per supplier, in their language. */
export async function sendApprovedRfq(tx: Tx, ctx: SupplyCtx, rfqId: string): Promise<OutgoingMessage[]> {
  const rfq = await tx.rfq.findUnique({
    where: { id: rfqId },
    include: { product: true, suppliers: { include: { supplier: true } } },
  });
  if (!rfq) throw notFound("RFQ");
  if (rfq.status !== "awaiting_approval") {
    throw new SupplyError(`RFQ-${rfq.number} is ${rfq.status.replace(/_/g, " ")}, so it can't be sent`, 409, "bad_state");
  }
  const settings = await getSettings(tx, ctx.merchantId);
  const store = await storeName(tx, ctx.merchantId);
  const now = new Date();
  const deadline = new Date(now.getTime() + settings.quoteWindowMinutes * 60_000);

  await tx.rfq.update({ where: { id: rfqId }, data: { status: "sent", sentAt: now, deadline } });
  await tx.rfqSupplier.updateMany({ where: { rfqId }, data: { status: "requested", lastOutboundAt: now } });

  const outbox: OutgoingMessage[] = rfq.suppliers.map((rs) => ({
    to: rs.supplier.phone,
    supplierId: rs.supplierId,
    flow: "rfq",
    refId: rfq.id,
    text: quoteRequest({
      lang: rs.supplier.language,
      supplierName: rs.supplier.name,
      storeName: store,
      quantity: rfq.quantity,
      product: rfq.product.name,
      variant: rfq.variant,
      city: rfq.deliveryCity || settings.deliveryCity,
    }),
  }));
  await logEvent(tx, ctx, {
    kind: "rfq_sent",
    rfqId,
    message: `Quote requests sent to ${rfq.suppliers.length} supplier${rfq.suppliers.length === 1 ? "" : "s"}; deadline ${deadline.toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Karachi" })}`,
    data: { deadline: deadline.toISOString() },
  });
  return outbox;
}

/** Owner rejected sending: back to draft, so it can be edited or cancelled. */
export async function rejectRfqSend(tx: Tx, ctx: SupplyCtx, rfqId: string) {
  const rfq = await tx.rfq.update({ where: { id: rfqId }, data: { status: "draft" } });
  await logEvent(tx, ctx, { kind: "rfq_rejected", rfqId, message: `Owner rejected sending RFQ-${rfq.number}` });
}

export async function cancelRfq(ctx: SupplyCtx, rfqId: string, input: unknown) {
  const { reason } = cancelRfqInput.parse(input);
  return db(ctx, async (tx) => {
    const rfq = await tx.rfq.findUnique({ where: { id: rfqId }, include: { orders: true } });
    if (!rfq) throw notFound("RFQ");
    if (rfq.status === "cancelled") return rfq;
    if (rfq.orders.some((o) => ["approved", "sent", "confirmed_by_supplier", "shipped", "received"].includes(o.status))) {
      throw new SupplyError("An order has already been placed for this RFQ", 409, "already_ordered");
    }
    const pendingPoIds = rfq.orders.filter((o) => o.status === "awaiting_approval").map((o) => o.id);
    await tx.purchaseOrder.updateMany({ where: { id: { in: pendingPoIds } }, data: { status: "cancelled" } });
    await tx.supplyApproval.updateMany({
      where: { status: "pending", refId: { in: [rfqId, ...pendingPoIds] } },
      data: { status: "rejected", decidedBy: "cancelled with the RFQ", decidedAt: new Date() },
    });
    const updated = await tx.rfq.update({ where: { id: rfqId }, data: { status: "cancelled", cancelReason: reason } });
    await logEvent(tx, ctx, { kind: "rfq_cancelled", rfqId, message: `RFQ-${rfq.number} cancelled: ${reason}` });
    return updated;
  });
}

/** Latest priced quote (or the latest reply) per supplier, for comparison. */
export async function comparisonEntries(tx: Tx, rfqId: string): Promise<ComparisonEntry[]> {
  const suppliers = await tx.rfqSupplier.findMany({
    where: { rfqId },
    include: { supplier: { select: { id: true, name: true, city: true } } },
  });
  const quotes = await tx.quote.findMany({ where: { rfqId }, orderBy: { createdAt: "desc" } });
  return suppliers.map((rs) => {
    const own = quotes.filter((q) => q.supplierId === rs.supplierId);
    const q = own.find((x) => x.unitPrice != null) ?? null;
    return {
      supplier: rs.supplier,
      status: rs.status,
      rounds: rs.round,
      quote: q && {
        id: q.id,
        unitPrice: q.unitPrice,
        quantity: q.quantity,
        deliveryDays: q.deliveryDays,
        deliveryCost: q.deliveryCost,
        paymentTerms: q.paymentTerms,
        isFinalOffer: q.isFinalOffer,
        status: q.status,
      },
    };
  });
}

async function markReady(tx: Tx, ctx: SupplyCtx, rfqId: string, why: string): Promise<OutgoingMessage[]> {
  const rfq = await tx.rfq.update({ where: { id: rfqId }, data: { status: "ready_for_decision", readyAt: new Date() } });
  const comparison = buildComparison(rfq, await comparisonEntries(tx, rfqId));
  await logEvent(tx, ctx, {
    kind: "rfq_ready",
    rfqId,
    message: `Ready for your decision (${why}). ${comparison.recommendation}`,
  });
  const msg = await toOwner(tx, ctx, {
    text: `RFQ-${rfq.number}: quotes are ready. ${comparison.recommendation}\nCompare: ${appUrl("supplyChain")}/supply/rfqs/${rfqId}/compare`,
    flow: "notify",
    refId: rfqId,
  });
  return msg ? [msg] : [];
}

/** When every invited supplier is done, the RFQ is ready for a decision. */
export async function checkReady(tx: Tx, ctx: SupplyCtx, rfqId: string): Promise<OutgoingMessage[]> {
  const rfq = await tx.rfq.findUnique({ where: { id: rfqId }, include: { suppliers: true } });
  if (!rfq || !OPEN_STATUSES.includes(rfq.status)) return [];
  if (!rfq.suppliers.every((s) => DONE_SUPPLIER.includes(s.status))) return [];
  return markReady(tx, ctx, rfqId, "all suppliers answered");
}

/** Close an RFQ whose deadline has passed. Returns messages to send. */
async function expireRfq(tx: Tx, ctx: SupplyCtx, rfqId: string): Promise<OutgoingMessage[]> {
  const rfq = await tx.rfq.findUnique({ where: { id: rfqId }, include: { suppliers: true } });
  if (!rfq || !OPEN_STATUSES.includes(rfq.status) || !rfq.deadline || rfq.deadline > new Date()) return [];
  const quotes = await tx.quote.findMany({ where: { rfqId }, orderBy: { createdAt: "desc" } });
  for (const rs of rfq.suppliers) {
    if (DONE_SUPPLIER.includes(rs.status)) continue;
    const priced = quotes.find((q) => q.supplierId === rs.supplierId && q.unitPrice != null);
    // Their last price stands as their offer; no price at all means no reply.
    await tx.rfqSupplier.update({ where: { id: rs.id }, data: { status: priced ? "final" : "no_reply" } });
    if (priced && (priced.status === "received" || priced.status === "countered")) {
      await tx.quote.update({ where: { id: priced.id }, data: { status: "final" } });
    }
  }
  await tx.quote.updateMany({ where: { rfqId, unitPrice: null, status: "received" }, data: { status: "expired" } });
  return markReady(tx, ctx, rfqId, "quote deadline passed");
}

/** Expire this merchant's overdue RFQs (on read, and from the cron route). */
export async function expireDue(ctx: SupplyCtx, rfqId?: string) {
  const outbox = await db(ctx, async (tx) => {
    const due = await tx.rfq.findMany({
      where: { status: { in: OPEN_STATUSES }, deadline: { lte: new Date() }, ...(rfqId ? { id: rfqId } : {}) },
      select: { id: true },
    });
    const out: OutgoingMessage[] = [];
    for (const r of due) out.push(...(await expireRfq(tx, ctx, r.id)));
    return out;
  });
  await flush(ctx, outbox);
  return outbox.length;
}

/** Cron: every merchant with an overdue RFQ. */
export async function expireAllDue() {
  const rows = await prisma().$queryRaw<{ t: string }[]>`SELECT supply_tenants_with_due_rfqs() AS t`;
  let merchants = 0;
  for (const { t } of rows) {
    await expireDue({ merchantId: t, source: "cron", actor: "system" });
    merchants++;
  }
  return { merchants };
}

export async function listRfqs(ctx: SupplyCtx, filter: { status?: RfqStatus } = {}) {
  await expireDue(ctx);
  return db(ctx, (tx) =>
    tx.rfq.findMany({
      where: filter.status ? { status: filter.status } : {},
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        product: { select: { id: true, name: true, variant: true } },
        suppliers: { select: { status: true } },
        _count: { select: { quotes: true } },
      },
    }),
  );
}

/** Full RFQ: quotes, who hasn't replied, time left, timeline, comparison. */
export async function getRfq(ctx: SupplyCtx, rfqId: string) {
  await expireDue(ctx, rfqId);
  return db(ctx, async (tx) => {
    const rfq = await tx.rfq.findUnique({
      where: { id: rfqId },
      include: {
        product: true,
        suppliers: { include: { supplier: true }, orderBy: { supplier: { name: "asc" } } },
        quotes: { include: { supplier: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
        orders: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!rfq) throw notFound("RFQ");
    // One connection per transaction: run these one after another.
    const events = await tx.supplyEvent.findMany({ where: { rfqId }, orderBy: { createdAt: "asc" } });
    const messages = await tx.supplyOutboundMessage.findMany({ where: { refId: rfqId }, orderBy: { createdAt: "asc" } });
    const approvals = await tx.supplyApproval.findMany({
      where: { refId: { in: [rfqId, ...rfq.orders.map((o) => o.id)] } },
      orderBy: { createdAt: "desc" },
    });
    const comparison = buildComparison(rfq, await comparisonEntries(tx, rfqId));
    const notReplied = rfq.suppliers
      .filter((s) => s.status === "requested" || s.status === "pending")
      .map((s) => ({ id: s.supplierId, name: s.supplier.name }));
    const timeLeftMs =
      rfq.deadline && OPEN_STATUSES.includes(rfq.status) ? Math.max(0, rfq.deadline.getTime() - Date.now()) : null;
    return { rfq, events, messages, approvals, comparison, notReplied, timeLeftMs };
  });
}

export async function compareQuotes(ctx: SupplyCtx, rfqId: string) {
  const { rfq, comparison } = await getRfq(ctx, rfqId);
  return { rfq, comparison };
}
