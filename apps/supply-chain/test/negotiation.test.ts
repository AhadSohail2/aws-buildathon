import { describe, expect, it } from "vitest";
import { decideCounter, type NegotiationInput } from "../lib/supply/negotiation";

const rs = (n: number) => n * 100;
const base: NegotiationInput = {
  unitPrice: rs(950),
  isFinalOffer: false,
  round: 0,
  maxRounds: 2,
  targetPrice: rs(780),
  maxPrice: rs(800),
  competingPrices: [],
};

describe("decideCounter", () => {
  it("counters at the target when nobody is cheaper", () => {
    expect(decideCounter(base)).toEqual({ action: "counter", price: rs(780), basis: "target_price" });
  });

  it("counters at the lowest competing quote when it is above target", () => {
    expect(decideCounter({ ...base, competingPrices: [rs(850), rs(790), rs(1200)] })).toEqual({
      action: "counter",
      price: rs(790),
      basis: "competing_quote",
    });
  });

  it("never offers above maxPrice", () => {
    const d = decideCounter({ ...base, competingPrices: [rs(850)] });
    expect(d).toEqual({ action: "counter", price: rs(800), basis: "competing_quote" });
    for (let price = rs(500); price <= rs(2000); price += rs(37)) {
      for (const competing of [[], [rs(810)], [rs(999), rs(1500)], [rs(600)]]) {
        const r = decideCounter({ ...base, unitPrice: price, competingPrices: competing });
        if (r.action === "counter") {
          expect(r.price).toBeLessThanOrEqual(base.maxPrice);
          expect(r.price).toBeLessThan(price);
        }
      }
    }
  });

  it("stops on a final offer, at or below target, and at max rounds", () => {
    expect(decideCounter({ ...base, isFinalOffer: true })).toEqual({ action: "stop", reason: "final_offer" });
    expect(decideCounter({ ...base, unitPrice: rs(780) })).toEqual({ action: "stop", reason: "at_or_below_target" });
    expect(decideCounter({ ...base, round: 2 })).toEqual({ action: "stop", reason: "max_rounds" });
  });

  it("does not counter when it could not ask for less", () => {
    expect(decideCounter({ ...base, unitPrice: rs(790), targetPrice: rs(780), maxPrice: rs(790) })).toEqual({
      action: "counter",
      price: rs(780),
      basis: "target_price",
    });
    expect(decideCounter({ ...base, unitPrice: rs(780.5), targetPrice: rs(780.2) })).toEqual({
      action: "stop",
      reason: "no_better_price",
    });
  });
});
