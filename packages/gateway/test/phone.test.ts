import { describe, expect, it } from "vitest";
import { normalizePhone, phonesMatch, toWhatsAppNumber } from "../src/phone";

describe("normalizePhone", () => {
  it("normalises local Pakistani mobiles", () => {
    expect(normalizePhone("03001234567")).toBe("923001234567");
    expect(normalizePhone("+92 300 1234567")).toBe("923001234567");
    expect(normalizePhone("00923001234567")).toBe("923001234567");
  });

  it("rejects empty and too-short numbers", () => {
    expect(() => normalizePhone("")).toThrow(/required/i);
    expect(() => normalizePhone("300123")).toThrow(/invalid/i);
  });
});

describe("phonesMatch / toWhatsAppNumber", () => {
  it("matches equivalent formats", () => {
    expect(phonesMatch("03001234567", "923001234567")).toBe(true);
    expect(toWhatsAppNumber("0300-1234567")).toBe("923001234567");
  });
});
