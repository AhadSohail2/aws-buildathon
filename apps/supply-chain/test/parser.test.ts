import { describe, expect, it } from "vitest";
import { normalizeText, parseSupplierReply } from "../lib/supply/parser";

const rs = (n: number) => n * 100;

describe("parseSupplierReply: the five example replies", () => {
  it("850 ka rate hai, 3 din mein delivery", () => {
    const r = parseSupplierReply("850 ka rate hai, 3 din mein delivery");
    expect(r.unitPrice).toBe(rs(850));
    expect(r.deliveryDays).toBe(3);
    expect(r.deliveryCost).toBeNull();
    expect(r.declined).toBe(false);
    expect(r.confidence).toBeGreaterThanOrEqual(0.7);
    // Delivery charges were not given: one clarifying question about them.
    expect(r.clarificationQuestion).toBe("delivery");
  });

  it("bhai 800 last hai, 200 pcs se kam nahi", () => {
    const r = parseSupplierReply("bhai 800 last hai, 200 pcs se kam nahi");
    expect(r.unitPrice).toBe(rs(800));
    expect(r.isFinalOffer).toBe(true);
    expect(r.quantity).toBe(200);
    expect(r.declined).toBe(false);
  });

  it("abhi stock nahi hai", () => {
    const r = parseSupplierReply("abhi stock nahi hai");
    expect(r.declined).toBe(true);
    expect(r.unitPrice).toBeNull();
    expect(r.needsClarification).toBe(false);
  });

  it("kal tak bata deta hun", () => {
    const r = parseSupplierReply("kal tak bata deta hun");
    expect(r.unitPrice).toBeNull();
    expect(r.deferred).toBe(true);
    expect(r.deliveryDays).toBeNull();
    expect(r.needsClarification).toBe(true);
    expect(r.clarificationQuestion).toBe("later");
  });

  it("۹۰۰ روپے، ڈیلیوری فری", () => {
    const r = parseSupplierReply("۹۰۰ روپے، ڈیلیوری فری");
    expect(r.unitPrice).toBe(rs(900));
    expect(r.deliveryCost).toBe(0);
    expect(r.confidence).toBeGreaterThanOrEqual(0.7);
  });
});

describe("PKR normalisation", () => {
  it.each([
    ["Rs. 1,200/- per piece", 1200],
    ["1.2k per piece", 1200],
    ["rate 950", 950],
    ["950/- delivery 4 din", 950],
    ["Rs 875 each, delivery Rs 1500, 5 days", 875],
    ["PKR 1,100 per pc", 1100],
  ])("%s → Rs %d", (text, expected) => {
    expect(parseSupplierReply(text).unitPrice).toBe(rs(expected));
  });

  it("turns a total into a per-piece price using the quantity asked for", () => {
    const r = parseSupplierReply("200 pcs ka total 1,70,000 hoga, delivery free", { quantity: 200 });
    expect(r.unitPrice).toBe(rs(850));
    expect(r.deliveryCost).toBe(0);
  });

  it("reads a large bare amount as a total", () => {
    expect(parseSupplierReply("Rs 160000 sab ka", { quantity: 200 }).unitPrice).toBe(rs(800));
  });

  it("reads delivery charges and days in English", () => {
    const r = parseSupplierReply("Our rate is 920 per piece. Delivery charges 1500, delivery in 4 days. 50% advance.");
    expect(r.unitPrice).toBe(rs(920));
    expect(r.deliveryCost).toBe(rs(1500));
    expect(r.deliveryDays).toBe(4);
    expect(r.paymentTerms).toContain("50% advance");
    expect(r.needsClarification).toBe(false);
  });

  it("reads Roman Urdu day words", () => {
    expect(parseSupplierReply("880 ka rate, do din mein delivery, delivery 1000").deliveryDays).toBe(2);
    expect(parseSupplierReply("rate 900 hai, ek hafta lagega delivery mein").deliveryDays).toBe(7);
  });

  it("converts Urdu digits", () => {
    expect(normalizeText("۱۲۳٤")).toBe("1234");
  });
});

describe("unclear replies", () => {
  it("asks about the price when there is no number", () => {
    const r = parseSupplierReply("ji bilkul maal hai, aap order dein");
    expect(r.unitPrice).toBeNull();
    expect(r.clarificationQuestion).toBe("price");
  });

  it("is unsure about a bare number among several", () => {
    const r = parseSupplierReply("120 aur 850");
    expect(r.confidence).toBeLessThan(0.7);
    expect(r.needsClarification).toBe(true);
  });

  it("recognises an order confirmation", () => {
    expect(parseSupplierReply("confirm").confirmed).toBe(true);
    expect(parseSupplierReply("Ji theek hai, confirm").confirmed).toBe(true);
  });
});
