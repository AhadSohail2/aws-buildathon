import { describe, expect, it } from "vitest";
import { detectCustomerLanguage, resolveReplyLanguage } from "../src/order-confirmation/language";

describe("detectCustomerLanguage", () => {
  it("detects Urdu script", () => {
    expect(detectCustomerLanguage("ہاں آرڈر ٹھیک ہے")).toBe("ur");
  });

  it("detects Roman Urdu", () => {
    expect(detectCustomerLanguage("haan order confirm kar do")).toBe("roman_ur");
    expect(detectCustomerLanguage("address change karna hai")).toBe("roman_ur");
  });

  it("defaults to English", () => {
    expect(detectCustomerLanguage("Yes please")).toBe("en");
    expect(detectCustomerLanguage("What is the total?")).toBe("en");
    expect(detectCustomerLanguage("cancel")).toBe("en");
    expect(detectCustomerLanguage("Please confirm this order")).toBe("en");
  });
});

describe("resolveReplyLanguage", () => {
  it("uses previous language when the message is empty", () => {
    expect(resolveReplyLanguage("", "roman_ur")).toBe("roman_ur");
  });
});
