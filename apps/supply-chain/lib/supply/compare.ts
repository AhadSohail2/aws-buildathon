/**
 * Quote comparison: landed total (unit price × quantity + delivery cost),
 * cheapest and fastest, and a one-line recommendation. Pure, no I/O.
 */
import type { RfqSupplierStatus } from "@crackastore/db";
import { formatRs } from "./money";

export interface ComparisonEntry {
  supplier: { id: string; name: string; city: string };
  status: RfqSupplierStatus;
  rounds: number;
  /** The supplier's latest quote that has a price, if any. */
  quote: {
    id: string;
    unitPrice: number | null;
    quantity: number | null;
    deliveryDays: number | null;
    deliveryCost: number | null;
    paymentTerms: string | null;
    isFinalOffer: boolean;
    status: string;
  } | null;
}

export interface ComparisonRow {
  supplierId: string;
  supplierName: string;
  city: string;
  status: RfqSupplierStatus;
  quoteId: string | null;
  unitPrice: number | null;
  deliveryCost: number | null;
  deliveryCostKnown: boolean;
  landedTotal: number | null;
  deliveryDays: number | null;
  paymentTerms: string | null;
  rounds: number;
  isFinal: boolean;
  /** Minimum order the supplier asked for, when above the RFQ quantity. */
  minimumOrder: number | null;
  aboveMaxPrice: boolean;
  eligible: boolean;
  cheapest: boolean;
  fastest: boolean;
  recommended: boolean;
}

export interface Comparison {
  rows: ComparisonRow[];
  recommendedSupplierId: string | null;
  recommendedQuoteId: string | null;
  recommendation: string;
}

export function buildComparison(rfq: { quantity: number; maxPrice: number }, entries: ComparisonEntry[]): Comparison {
  const rows: ComparisonRow[] = entries.map((e) => {
    const q = e.quote;
    const unitPrice = q?.unitPrice ?? null;
    const deliveryCostKnown = q?.deliveryCost != null;
    const landedTotal = unitPrice != null ? unitPrice * rfq.quantity + (q?.deliveryCost ?? 0) : null;
    const minimumOrder = q?.quantity != null && q.quantity > rfq.quantity ? q.quantity : null;
    const aboveMaxPrice = unitPrice != null && unitPrice > rfq.maxPrice;
    return {
      supplierId: e.supplier.id,
      supplierName: e.supplier.name,
      city: e.supplier.city,
      status: e.status,
      quoteId: q?.id ?? null,
      unitPrice,
      deliveryCost: q?.deliveryCost ?? null,
      deliveryCostKnown,
      landedTotal,
      deliveryDays: q?.deliveryDays ?? null,
      paymentTerms: q?.paymentTerms ?? null,
      rounds: e.rounds,
      isFinal: Boolean(q && (q.isFinalOffer || q.status === "final")),
      minimumOrder,
      aboveMaxPrice,
      eligible: unitPrice != null && !aboveMaxPrice && minimumOrder == null && e.status !== "declined",
      cheapest: false,
      fastest: false,
      recommended: false,
    };
  });

  const eligible = rows.filter((r) => r.eligible);
  const minTotal = Math.min(...eligible.map((r) => r.landedTotal as number));
  const days = eligible.map((r) => r.deliveryDays).filter((d): d is number => d != null);
  const minDays = days.length ? Math.min(...days) : null;
  for (const r of eligible) {
    r.cheapest = r.landedTotal === minTotal;
    r.fastest = minDays != null && r.deliveryDays === minDays;
  }

  // Cheapest landed total wins; a tie goes to the faster delivery.
  const pick = [...eligible].sort(
    (a, b) => (a.landedTotal as number) - (b.landedTotal as number) || (a.deliveryDays ?? 999) - (b.deliveryDays ?? 999),
  )[0];
  if (pick) pick.recommended = true;

  rows.sort((a, b) => {
    if (a.landedTotal == null) return b.landedTotal == null ? a.supplierName.localeCompare(b.supplierName) : 1;
    if (b.landedTotal == null) return -1;
    return a.landedTotal - b.landedTotal;
  });

  let recommendation: string;
  if (pick) {
    const when = pick.deliveryDays != null ? `delivery in ${pick.deliveryDays} day${pick.deliveryDays === 1 ? "" : "s"}` : "delivery time not given";
    const fast = pick.fastest && eligible.length > 1 ? " (fastest too)" : "";
    const cost = pick.deliveryCostKnown ? "" : ", delivery charges not given";
    recommendation = `Recommended: ${pick.supplierName}, lowest total (${formatRs(pick.landedTotal)}), ${when}${fast}${cost}.`;
  } else if (rows.some((r) => r.unitPrice != null)) {
    recommendation = `No quote is within your max price (${formatRs(rfq.maxPrice)}) and quantity. Cancel the RFQ or raise the limit.`;
  } else {
    recommendation = "No quotes yet.";
  }

  return {
    rows,
    recommendedSupplierId: pick?.supplierId ?? null,
    recommendedQuoteId: pick?.quoteId ?? null,
    recommendation,
  };
}
