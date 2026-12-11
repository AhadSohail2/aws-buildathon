/**
 * What happens when a supplier replies to a quote request or counter-offer:
 * parse → record the quote (always keeping the raw message) → one
 * clarifying question if needed → negotiate within the owner's limits →
 * mark the supplier done and check whether the RFQ is ready.
 */
import type { Quote, Rfq, RfqSupplier, Supplier, Tx } from "@crackastore/db";
import type { SupplyCtx } from "./context";
import { logEvent } from "./events";
import type { OutgoingMessage } from "./gateway";
import { clarifyingQuestion, counterOffer } from "./messages";
import { formatRs } from "./money";
import { decideCounter } from "./negotiation";
import { defaultParser, MIN_CONFIDENCE, type ParsedReply, type ReplyParser } from "./parser";
import { checkReady } from "./rfq";

export interface ReplyInput {
  rfq: Rfq;
  rs: RfqSupplier & { supplier: Supplier };
  text: string;
  inboundMessageId: string;
  parser?: ReplyParser;
}

export interface ReplyOutcome {
  outcome: "declined" | "clarifying" | "flagged" | "countered" | "final" | "updated" | "recorded";
  outbox: OutgoingMessage[];
  parsed: ParsedReply;
}

function deadlineLabel(rfq: Rfq) {
  return rfq.deadline
    ? rfq.deadline.toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Karachi" })
    : undefined;
}

export async function handleSupplierReply(tx: Tx, ctx: SupplyCtx, input: ReplyInput): Promise<ReplyOutcome> {
  const { rfq, rs, text } = input;
  const supplier = rs.supplier;
  const parsed = await (input.parser ?? defaultParser)(text, { quantity: rfq.quantity });
  const outbox: OutgoingMessage[] = [];
  const now = new Date();
  const base = { tenantId: ctx.merchantId, rfqId: rfq.id, supplierId: supplier.id, inboundMessageId: input.inboundMessageId };

  if (rfq.status === "sent") await tx.rfq.update({ where: { id: rfq.id }, data: { status: "collecting" } });
  await tx.rfqSupplier.update({ where: { id: rs.id }, data: { lastInboundAt: now } });

  const ask = async (missing: "price" | "delivery" | "later") => {
    outbox.push({
      to: supplier.phone,
      supplierId: supplier.id,
      flow: "rfq",
      refId: rfq.id,
      text: clarifyingQuestion(supplier.language, missing, deadlineLabel(rfq)),
    });
    await tx.rfqSupplier.update({
      where: { id: rs.id },
      data: { status: "clarifying", clarificationsAsked: { increment: 1 }, lastOutboundAt: now },
    });
    await logEvent(tx, ctx, {
      kind: "clarification_asked",
      rfqId: rfq.id,
      supplierId: supplier.id,
      message: `Asked ${supplier.name} a clarifying question (${missing === "later" ? "reply pending" : `missing ${missing}`})`,
    });
  };

  const flag = async (reason: string): Promise<ReplyOutcome> => {
    await tx.rfqSupplier.update({ where: { id: rs.id }, data: { status: "flagged", flagReason: reason } });
    await logEvent(tx, ctx, { kind: "needs_owner", rfqId: rfq.id, supplierId: supplier.id, message: `${supplier.name}: ${reason}` });
    outbox.push(...(await checkReady(tx, ctx, rfq.id)));
    return { outcome: "flagged", outbox, parsed };
  };

  // 1. Declined.
  if (parsed.declined) {
    await tx.quote.create({
      data: { ...base, round: rs.round, rawMessage: text, parsedConfidence: parsed.confidence, status: "declined" },
    });
    await tx.rfqSupplier.update({ where: { id: rs.id }, data: { status: "declined" } });
    await logEvent(tx, ctx, { kind: "supplier_declined", rfqId: rfq.id, supplierId: supplier.id, message: `${supplier.name} declined: "${text}"` });
    outbox.push(...(await checkReady(tx, ctx, rfq.id)));
    return { outcome: "declined", outbox, parsed };
  }

  const previous = await tx.quote.findFirst({
    where: { rfqId: rfq.id, supplierId: supplier.id, unitPrice: { not: null } },
    orderBy: { createdAt: "desc" },
  });

  // 2. No price in this reply.
  if (parsed.unitPrice == null) {
    const extra = parsed.deliveryDays != null || parsed.deliveryCost != null || parsed.paymentTerms != null;
    if (extra && previous) {
      // Answer to "delivery kitne din / charges?": complete the last quote.
      const updated = await tx.quote.update({
        where: { id: previous.id },
        data: {
          deliveryDays: parsed.deliveryDays ?? previous.deliveryDays,
          deliveryCost: parsed.deliveryCost ?? previous.deliveryCost,
          paymentTerms: parsed.paymentTerms ?? previous.paymentTerms,
          rawMessage: `${previous.rawMessage}\n${text}`,
        },
      });
      await logEvent(tx, ctx, { kind: "quote_updated", rfqId: rfq.id, supplierId: supplier.id, message: `${supplier.name} added delivery details: "${text}"` });
      return negotiate(tx, ctx, { rfq, rs, quote: updated, outbox, parsed, outcomeIfStop: "updated" });
    }
    await tx.quote.create({
      data: { ...base, round: rs.round, rawMessage: text, parsedConfidence: parsed.confidence, status: "received" },
    });
    if (rs.clarificationsAsked === 0) {
      await ask(parsed.deferred ? "later" : "price");
      return { outcome: "clarifying", outbox, parsed };
    }
    return flag(`unclear reply after a clarifying question: "${text}"`);
  }

  // 3. A price. Keep delivery details from their earlier reply if not repeated.
  const quote = await tx.quote.create({
    data: {
      ...base,
      round: rs.round,
      unitPrice: parsed.unitPrice,
      quantity: parsed.quantity,
      deliveryDays: parsed.deliveryDays ?? previous?.deliveryDays ?? null,
      deliveryCost: parsed.deliveryCost ?? previous?.deliveryCost ?? null,
      paymentTerms: parsed.paymentTerms ?? previous?.paymentTerms ?? null,
      isFinalOffer: parsed.isFinalOffer,
      rawMessage: text,
      parsedConfidence: parsed.confidence,
      status: "received",
    },
  });
  await logEvent(tx, ctx, {
    kind: "quote_received",
    rfqId: rfq.id,
    supplierId: supplier.id,
    message: `${supplier.name} quoted ${formatRs(quote.unitPrice)} per piece${quote.deliveryDays != null ? `, ${quote.deliveryDays} days` : ""}${quote.deliveryCost != null ? `, delivery ${quote.deliveryCost === 0 ? "free" : formatRs(quote.deliveryCost)}` : ""}${quote.isFinalOffer ? " (final offer)" : ""}`,
    data: { confidence: parsed.confidence, raw: text },
  });

  if (parsed.confidence < MIN_CONFIDENCE) {
    if (rs.clarificationsAsked === 0) {
      await ask("price");
      return { outcome: "clarifying", outbox, parsed };
    }
    return flag(`price unclear (confidence ${parsed.confidence}): "${text}"`);
  }
  const missingDelivery = quote.deliveryDays == null || quote.deliveryCost == null;
  if (missingDelivery && rs.clarificationsAsked === 0 && !quote.isFinalOffer) {
    await ask("delivery");
    return { outcome: "clarifying", outbox, parsed };
  }
  return negotiate(tx, ctx, { rfq, rs, quote, outbox, parsed, outcomeIfStop: "final" });
}

async function negotiate(
  tx: Tx,
  ctx: SupplyCtx,
  p: {
    rfq: Rfq;
    rs: RfqSupplier & { supplier: Supplier };
    quote: Quote;
    outbox: OutgoingMessage[];
    parsed: ParsedReply;
    outcomeIfStop: "final" | "updated";
  },
): Promise<ReplyOutcome> {
  const { rfq, rs, quote, outbox, parsed } = p;
  const supplier = rs.supplier;
  const others = await tx.quote.findMany({
    where: { rfqId: rfq.id, supplierId: { not: supplier.id }, unitPrice: { not: null }, status: { not: "declined" } },
    orderBy: { createdAt: "desc" },
  });
  const latestBySupplier = new Map<string, number>();
  for (const q of others) if (!latestBySupplier.has(q.supplierId)) latestBySupplier.set(q.supplierId, q.unitPrice as number);

  const decision = decideCounter({
    unitPrice: quote.unitPrice as number,
    isFinalOffer: quote.isFinalOffer,
    round: rs.round,
    maxRounds: rfq.maxRounds,
    targetPrice: rfq.targetPrice,
    maxPrice: rfq.maxPrice,
    competingPrices: [...latestBySupplier.values()],
  });

  if (decision.action === "counter") {
    // Safety net: the counter can never exceed the owner's maximum.
    if (decision.price > rfq.maxPrice) throw new Error("Counter-offer above maxPrice");
    await tx.quote.update({ where: { id: quote.id }, data: { status: "countered" } });
    await tx.rfqSupplier.update({
      where: { id: rs.id },
      data: { status: "negotiating", round: { increment: 1 }, lastOutboundAt: new Date() },
    });
    await tx.rfq.update({ where: { id: rfq.id }, data: { status: "negotiating" } });
    outbox.push({
      to: supplier.phone,
      supplierId: supplier.id,
      flow: "negotiate",
      refId: rfq.id,
      text: counterOffer({ lang: supplier.language, supplierName: supplier.name, price: decision.price }),
    });
    await logEvent(tx, ctx, {
      kind: "counter_sent",
      rfqId: rfq.id,
      supplierId: supplier.id,
      message: `Counter-offer to ${supplier.name}: asked for ${formatRs(decision.price)} (round ${rs.round + 1} of ${rfq.maxRounds}, ${decision.basis === "competing_quote" ? "lowest competing quote" : "your target price"})`,
      data: { price: decision.price, basis: decision.basis, theirPrice: quote.unitPrice },
    });
    return { outcome: "countered", outbox, parsed };
  }

  const reasons = {
    final_offer: "final offer",
    at_or_below_target: "at or below your target",
    max_rounds: "no negotiation rounds left",
    no_better_price: "no room to ask for less",
  } as const;
  await tx.quote.update({ where: { id: quote.id }, data: { status: "final" } });
  await tx.rfqSupplier.update({ where: { id: rs.id }, data: { status: "final" } });
  await logEvent(tx, ctx, {
    kind: "supplier_final",
    rfqId: rfq.id,
    supplierId: supplier.id,
    message: `${supplier.name}: ${formatRs(quote.unitPrice)} stands (${reasons[decision.reason]})`,
  });
  outbox.push(...(await checkReady(tx, ctx, rfq.id)));
  return { outcome: p.outcomeIfStop, outbox, parsed };
}
