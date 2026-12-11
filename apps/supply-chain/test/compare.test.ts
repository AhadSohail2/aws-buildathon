import { describe, expect, it } from "vitest";
import { buildComparison, type ComparisonEntry } from "../lib/supply/compare";

const rs = (n: number) => n * 100;
const entry = (
  name: string,
  quote: Partial<NonNullable<ComparisonEntry["quote"]>> | null,
  status: ComparisonEntry["status"] = "final",
): ComparisonEntry => ({
  supplier: { id: name.toLowerCase().replace(/\s/g, "-"), name, city: "Lahore" },
  status,
  rounds: 1,
  quote: quote && {
    id: `q-${name}`,
    unitPrice: null,
    quantity: null,
    deliveryDays: null,
    deliveryCost: null,
    paymentTerms: null,
    isFinalOffer: false,
    status: "final",
    ...quote,
  },
});

describe("buildComparison", () => {
  const rfq = { quantity: 200, maxPrice: rs(850) };

  it("ranks by landed total and recommends the cheapest", () => {
    const c = buildComparison(rfq, [
      entry("Bilal Fabrics", { unitPrice: rs(790), deliveryCost: rs(4000), deliveryDays: 5 }), // 162,000
      entry("Ali Traders", { unitPrice: rs(800), deliveryCost: 0, deliveryDays: 3 }), // 160,000
      entry("Karachi Lawn House", null, "declined"),
      entry("Faisal Textile", null, "no_reply"),
    ]);
    expect(c.rows.map((r) => r.supplierName)).toEqual(["Ali Traders", "Bilal Fabrics", "Faisal Textile", "Karachi Lawn House"]);
    expect(c.rows[0].landedTotal).toBe(rs(160_000));
    expect(c.rows[1].landedTotal).toBe(rs(162_000));
    expect(c.recommendedSupplierId).toBe("ali-traders");
    expect(c.rows[0]).toMatchObject({ cheapest: true, fastest: true, recommended: true });
    expect(c.recommendation).toBe("Recommended: Ali Traders, lowest total (Rs 160,000), delivery in 3 days (fastest too).");
  });

  it("uses landed total, not unit price", () => {
    const c = buildComparison(rfq, [
      entry("Cheap Unit", { unitPrice: rs(780), deliveryCost: rs(8000), deliveryDays: 4 }), // 164,000
      entry("Free Delivery", { unitPrice: rs(810), deliveryCost: 0, deliveryDays: 6 }), // 162,000
    ]);
    expect(c.recommendedSupplierId).toBe("free-delivery");
    expect(c.rows.find((r) => r.fastest)?.supplierName).toBe("Cheap Unit");
  });

  it("never recommends a quote above max price or with a higher minimum order", () => {
    const c = buildComparison(rfq, [
      entry("Too Dear", { unitPrice: rs(900), deliveryCost: 0, deliveryDays: 1 }),
      entry("Big MOQ", { unitPrice: rs(700), deliveryCost: 0, quantity: 500, deliveryDays: 2 }),
    ]);
    expect(c.recommendedSupplierId).toBeNull();
    expect(c.recommendation).toMatch(/No quote is within your max price/);
  });

  it("breaks a tie on total with faster delivery", () => {
    const c = buildComparison(rfq, [
      entry("Slow", { unitPrice: rs(800), deliveryCost: 0, deliveryDays: 7 }),
      entry("Quick", { unitPrice: rs(800), deliveryCost: 0, deliveryDays: 2 }),
    ]);
    expect(c.recommendedSupplierId).toBe("quick");
  });
});
