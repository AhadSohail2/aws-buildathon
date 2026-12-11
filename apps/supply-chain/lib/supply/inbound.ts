/**
 * Replies coming in from the WhatsApp gateway:
 *   POST /api/supply/inbound { merchantId, from, text, messageId, context, receivedAt }
 *
 * receiveInbound() stores the message (the unique messageId turns a
 * redelivery into a no-op) and returns at once; processInbound() runs after
 * the response (next/server `after()`), routes the reply and sends answers.
 */
import { Prisma } from "@crackastore/db";
import { db, type SupplyCtx } from "./context";
import { logEvent } from "./events";
import { flush, type OutgoingMessage } from "./gateway";
import { parseReply } from "./ai";
import { normalizePkPhone } from "./phone";
import { handleOrderReply } from "./purchaseOrders";
import { handleSupplierReply } from "./quotes";
import { OPEN_STATUSES } from "./rfq";
import { inboundInput } from "./schemas";

export function gatewayCtx(merchantId: string): SupplyCtx {
  return { merchantId, source: "gateway", actor: "system", actorName: null };
}

export async function receiveInbound(input: unknown): Promise<{ id: string | null; duplicate: boolean; merchantId: string }> {
  const v = inboundInput.parse(input);
  const ctx = gatewayCtx(v.merchantId);
  try {
    const row = await db(ctx, (tx) =>
      tx.supplyInboundMessage.create({
        data: {
          tenantId: v.merchantId,
          messageId: v.messageId,
          fromPhone: normalizePkPhone(v.from) ?? v.from,
          text: v.text,
          context: (v.context ?? undefined) as Prisma.InputJsonValue | undefined,
          receivedAt: v.receivedAt ?? new Date(),
        },
      }),
    );
    return { id: row.id, duplicate: false, merchantId: v.merchantId };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { id: null, duplicate: true, merchantId: v.merchantId };
    }
    throw e;
  }
}

type Context = { flow?: string; refId?: string } | null;

export async function processInbound(merchantId: string, inboundId: string): Promise<string> {
  const ctx = gatewayCtx(merchantId);
  const outbox: OutgoingMessage[] = [];
  // Read the reply first (the AI call may take seconds), outside the transaction.
  const pre = await db(ctx, async (tx) => {
    const m = await tx.supplyInboundMessage.findUnique({ where: { id: inboundId }, select: { text: true, fromPhone: true, processedAt: true } });
    if (!m || m.processedAt) return null;
    const open = await tx.rfqSupplier.findFirst({
      where: { supplier: { phone: m.fromPhone }, rfq: { status: { in: OPEN_STATUSES } } },
      orderBy: { lastOutboundAt: "desc" },
      select: { rfq: { select: { quantity: true } } },
    });
    return { text: m.text, quantity: open?.rfq.quantity };
  });
  if (!pre) return "already_processed";
  const parsed = await parseReply(pre.text, { quantity: pre.quantity });
  const outcome = await db(ctx, async (tx) => {
    // Lock the row so two workers never process the same message.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM supply_inbound_messages WHERE id = ${inboundId} AND "processedAt" IS NULL FOR UPDATE SKIP LOCKED`;
    if (locked.length === 0) return "already_processed";
    const msg = await tx.supplyInboundMessage.findUniqueOrThrow({ where: { id: inboundId } });
    const context = (msg.context ?? null) as Context;

    const done = async (result: string) => {
      await tx.supplyInboundMessage.update({ where: { id: inboundId }, data: { processedAt: new Date(), outcome: result } });
      return result;
    };

    const supplier = await tx.supplier.findFirst({ where: { phone: msg.fromPhone } });
    if (!supplier) return done("unknown_sender");

    // Order replies ("confirm").
    const orderId =
      context?.flow === "order" && context.refId
        ? context.refId
        : (await tx.purchaseOrder.findFirst({
            where: { supplierId: supplier.id, status: "sent" },
            orderBy: { sentAt: "desc" },
            select: { id: true },
          }))?.id;
    const openRs = await tx.rfqSupplier.findFirst({
      where: {
        supplierId: supplier.id,
        ...(context?.refId && context.flow !== "order" ? { rfqId: context.refId } : {}),
        rfq: { status: { in: OPEN_STATUSES } },
      },
      orderBy: { lastOutboundAt: "desc" },
      include: { supplier: true, rfq: true },
    });
    if (orderId && (context?.flow === "order" || !openRs)) {
      return done(await handleOrderReply(tx, ctx, orderId, msg.text, parsed.confirmed));
    }

    if (!openRs) {
      await logEvent(tx, ctx, { kind: "late_reply", supplierId: supplier.id, message: `${supplier.name} wrote after quoting closed: "${msg.text}"` });
      return done("no_open_rfq");
    }
    if (["final", "declined", "no_reply", "flagged"].includes(openRs.status)) {
      await logEvent(tx, ctx, {
        kind: "extra_reply",
        rfqId: openRs.rfqId,
        supplierId: supplier.id,
        message: `${supplier.name} wrote again: "${msg.text}"`,
      });
      return done("logged");
    }
    const result = await handleSupplierReply(tx, ctx, {
      rfq: openRs.rfq,
      rs: openRs,
      text: msg.text,
      inboundMessageId: msg.messageId,
      parser: () => parsed,
    });
    outbox.push(...result.outbox);
    return done(result.outcome);
  });
  await flush(ctx, outbox);
  return outcome;
}
