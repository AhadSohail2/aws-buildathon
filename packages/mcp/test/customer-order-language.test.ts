import { describe, expect, it } from "vitest";
import { resolveOrderLanguage } from "../src/customer-order/language";
import { fallbackExtract } from "../src/customer-order/extract";
import { renderReplyBrief } from "../src/customer-order/templates";

describe("resolveOrderLanguage", () => {
  it("defaults first product-like message to roman_ur", () => {
    expect(resolveOrderLanguage("White Lawn Suit")).toBe("roman_ur");
  });

  it("keeps prior language on short yes/ok", () => {
    expect(resolveOrderLanguage("ok", "roman_ur")).toBe("roman_ur");
    expect(resolveOrderLanguage("haan", "ur")).toBe("ur");
  });

  it("switches to Urdu script when present", () => {
    expect(resolveOrderLanguage("ہاں", "roman_ur")).toBe("ur");
  });

  it("keeps English when the message is clearly English", () => {
    expect(resolveOrderLanguage("I want this please")).toBe("en");
  });
});

describe("fallbackExtract", () => {
  it("treats confirm phrases only on the confirm slot", () => {
    expect(fallbackExtract({ message: "ok", pendingSlot: "confirm" }).intent).toBe("confirm");
    expect(fallbackExtract({ message: "ok", pendingSlot: "qty" }).intent).not.toBe("confirm");
  });

  it("reads qty from the message on the qty slot", () => {
    expect(fallbackExtract({ message: "2", pendingSlot: "qty" }).qty).toBe(2);
  });
});

describe("renderReplyBrief", () => {
  it("renders a roman_ur greeting with the store name", () => {
    const text = renderReplyBrief({ kind: "greeting", storeName: "Noor Textiles" }, "roman_ur");
    expect(text).toContain("Noor Textiles");
    expect(text.toLowerCase()).toContain("assalam");
  });
});
