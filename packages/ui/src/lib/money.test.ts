import { describe, expect, it } from "vitest";
import { formatMoney, toMinor } from "./money";

describe("formatMoney", () => {
  it("formats whole rupees from paisa with thousands separators", () => {
    expect(formatMoney(645000)).toBe("Rs 6,450");
    expect(formatMoney(48230000)).toBe("Rs 482,300");
    expect(formatMoney(95000)).toBe("Rs 950");
    expect(formatMoney(0)).toBe("Rs 0");
  });

  it("shows paisa only when present", () => {
    expect(formatMoney(645050)).toBe("Rs 6,450.50");
    expect(formatMoney(5)).toBe("Rs 0.05");
  });

  it("formats negatives with a real minus sign", () => {
    expect(formatMoney(-20000)).toBe("−Rs 200");
  });

  it("can hide the symbol and switch currency", () => {
    expect(formatMoney(120000, { hideSymbol: true })).toBe("1,200");
    expect(formatMoney(120000, { currency: "AED" })).toBe("AED 1,200");
  });

  it("rejects non-integer amounts so floats never reach the UI", () => {
    expect(() => formatMoney(64.5)).toThrow(TypeError);
    expect(() => formatMoney(Number.NaN)).toThrow(TypeError);
  });
});

describe("toMinor", () => {
  it("converts rupees to paisa without float drift", () => {
    expect(toMinor(6450)).toBe(645000);
    expect(toMinor(19.99)).toBe(1999);
    expect(toMinor(0.1 + 0.2)).toBe(30);
  });
});
