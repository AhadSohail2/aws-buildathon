/**
 * Negotiation stays inside the owner's limits. Pure function, no I/O:
 * the RFQ service sends whatever it returns.
 *
 * - Counter only while the supplier's price is above target, the offer is
 *   not final, and rounds are left.
 * - Counter at the lowest competing quote (below this supplier's price) or
 *   the target price, whichever is higher, and never above maxPrice.
 * - A counter only asks for a better rate. It never accepts a price or an
 *   order; that is the owner's decision.
 */
export interface NegotiationInput {
  /** All prices in paisa. */
  unitPrice: number;
  isFinalOffer: boolean;
  /** Counter-offers already sent to this supplier. */
  round: number;
  maxRounds: number;
  targetPrice: number;
  maxPrice: number;
  /** Latest prices from the other suppliers on this RFQ. */
  competingPrices: number[];
}

export type NegotiationDecision =
  | { action: "counter"; price: number; basis: "competing_quote" | "target_price" }
  | { action: "stop"; reason: "final_offer" | "at_or_below_target" | "max_rounds" | "no_better_price" };

export function decideCounter(i: NegotiationInput): NegotiationDecision {
  if (i.isFinalOffer) return { action: "stop", reason: "final_offer" };
  if (i.unitPrice <= i.targetPrice) return { action: "stop", reason: "at_or_below_target" };
  if (i.round >= i.maxRounds) return { action: "stop", reason: "max_rounds" };

  const cheaper = i.competingPrices.filter((p) => p > 0 && p < i.unitPrice);
  const lowestCompeting = cheaper.length ? Math.min(...cheaper) : null;
  let price = i.targetPrice;
  let basis: "competing_quote" | "target_price" = "target_price";
  if (lowestCompeting != null && lowestCompeting > i.targetPrice) {
    price = lowestCompeting;
    basis = "competing_quote";
  }
  // Whole rupees (asking for paisa looks odd in a chat), rounded up so the
  // counter never goes below the target, then the hard ceiling: never above
  // the owner's maximum.
  price = Math.ceil(price / 100) * 100;
  if (price > i.maxPrice) price = Math.floor(i.maxPrice / 100) * 100;
  if (price >= i.unitPrice || price <= 0) return { action: "stop", reason: "no_better_price" };
  return { action: "counter", price, basis };
}
