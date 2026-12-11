/**
 * Approvals: the owner releases every risky action (sending an RFQ,
 * placing an order). Only the owner can decide: from the dashboard, or by
 * tapping Approve/Reject on WhatsApp (the gateway calls in). Agents, API
 * keys and MCP tools can create approval requests but never decide them.
 */
import type { SupplyApprovalStatus } from "@crackastore/db";
import { db, notFound, SupplyError, type SupplyCtx } from "./context";
import { logEvent } from "./events";
import { flush, type OutgoingMessage } from "./gateway";
import { placeApprovedOrder, rejectOrder } from "./purchaseOrders";
import { rejectRfqSend, sendApprovedRfq } from "./rfq";

export function canDecide(ctx: SupplyCtx): boolean {
  if (ctx.source === "gateway") return ctx.actor === "owner";
  return ctx.source === "dashboard" && ctx.actor === "owner" && ctx.role === "owner";
}

export async function decideApproval(ctx: SupplyCtx, approvalId: string, decision: "approve" | "reject") {
  if (!canDecide(ctx)) {
    throw new SupplyError("Only the store owner can approve or reject", 403, "owner_only");
  }
  const outbox: OutgoingMessage[] = [];
  const approval = await db(ctx, async (tx) => {
    const a = await tx.supplyApproval.findUnique({ where: { id: approvalId } });
    if (!a) throw notFound("Approval");
    if (a.status !== "pending") throw new SupplyError(`This request was already ${a.status}`, 409, "already_decided");
    const status: SupplyApprovalStatus = decision === "approve" ? "approved" : "rejected";
    // Conditional update: a double tap (WhatsApp + dashboard) decides once.
    const res = await tx.supplyApproval.updateMany({
      where: { id: approvalId, status: "pending" },
      data: { status, decidedBy: ctx.actorName ?? "owner", decidedAt: new Date() },
    });
    if (res.count === 0) throw new SupplyError("This request was already decided", 409, "already_decided");

    const isRfq = a.type === "send_rfq";
    await logEvent(tx, ctx, {
      kind: `approval_${status}`,
      ...(isRfq ? { rfqId: a.refId } : { orderId: a.refId }),
      message: `Owner ${status} ${isRfq ? "sending the quote requests" : "the order"}`,
      data: { approvalId },
    });
    if (decision === "approve") {
      outbox.push(...(isRfq ? await sendApprovedRfq(tx, ctx, a.refId) : await placeApprovedOrder(tx, ctx, a.refId)));
    } else if (isRfq) await rejectRfqSend(tx, ctx, a.refId);
    else await rejectOrder(tx, ctx, a.refId);
    return { ...a, status };
  });
  const sent = await flush(ctx, outbox);
  return { approval, messages: sent };
}

export async function listApprovals(ctx: SupplyCtx, filter: { status?: SupplyApprovalStatus } = {}) {
  return db(ctx, (tx) =>
    tx.supplyApproval.findMany({
      where: filter.status ? { status: filter.status } : {},
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 100,
    }),
  );
}

export async function pendingApprovalCount(ctx: SupplyCtx) {
  return db(ctx, (tx) => tx.supplyApproval.count({ where: { status: "pending" } }));
}
