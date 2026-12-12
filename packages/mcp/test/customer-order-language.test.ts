import { describe, expect, it } from "vitest";
import { resolveOrderLanguage } from "../src/customer-order/language";
import { fallbackExtract, isBrowseMessage, isSocialMessage } from "../src/customer-order/extract";
import { renderReplyBrief } from "../src/customer-order/templates";

describe("resolveOrderLanguage", () => {
  it("defaults first product-like message to English", () => {
    expect(resolveOrderLanguage("White Lawn Suit")).toBe("en");
    expect(resolveOrderLanguage("hi")).toBe("en");
  });

  it("switches to Roman Urdu only when the customer clearly uses it", () => {
    expect(resolveOrderLanguage("mujhe white lawn chahiye")).toBe("roman_ur");
  });

  it("keeps prior language on short yes/ok", () => {
    expect(resolveOrderLanguage("ok", "roman_ur")).toBe("roman_ur");
    expect(resolveOrderLanguage("haan", "ur")).toBe("ur");
  });

  it("switches to Urdu script when present", () => {
    expect(resolveOrderLanguage("ہاں", "en")).toBe("ur");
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

  it("treats greetings and small talk as greetings, not product names", () => {
    for (const message of ["hello", "Hi there", "assalam o alaikum", "how are you", "thanks"]) {
      const extracted = fallbackExtract({ message, pendingSlot: "product" });
      expect(extracted.intent).toBe("greeting");
      expect(extracted.productQuery).toBeNull();
    }
    expect(isSocialMessage("salam bhai")).toBe(true);
  });

  it("treats catalog questions as browse, not a product name", () => {
    for (const message of ["what do you have", "kya available hai", "menu", "kuch dikhao"]) {
      expect(isBrowseMessage(message)).toBe(true);
      const extracted = fallbackExtract({ message, pendingSlot: "product" });
      expect(extracted.intent).toBe("browse");
      expect(extracted.productQuery).toBeNull();
    }
  });

  it("still treats a product phrase as a product", () => {
    const extracted = fallbackExtract({ message: "White Lawn Suit", pendingSlot: "product" });
    expect(extracted.intent).toBe("product");
    expect(extracted.productQuery).toBe("White Lawn Suit");
  });
});

describe("renderReplyBrief", () => {
  it("renders a professional English greeting with the store name", () => {
    const text = renderReplyBrief({ kind: "greeting", storeName: "Noor Textiles" }, "en");
    expect(text).toContain("Noor Textiles");
    expect(text).toMatch(/Hello/i);
    expect(text).toMatch(/order/i);
  });

  it("renders a structured English order summary", () => {
    const text = renderReplyBrief(
      {
        kind: "summary",
        lines: [{ name: "White Lawn Suit", variant: "", qty: 2, unitPrice: 345_000 }],
        subtotal: 690_000,
        deliveryFee: 15_000,
        total: 705_000,
        name: "Ali",
        phone: "+92 300 1234567",
        city: "Lahore",
        address: "House 12 Street 4",
      },
      "en",
    );
    expect(text).toContain("Please confirm your order");
    expect(text).toContain("White Lawn Suit");
    expect(text).toContain("Cash on Delivery");
    expect(text).toMatch(/Reply YES/i);
  });

  it("lists up to five products with a reply prompt", () => {
    const text = renderReplyBrief(
      {
        kind: "catalog",
        products: [
          {
            id: "p1",
            name: "White Lawn Suit",
            sku: "WLS",
            price: 345_000,
            stock: 12,
            description: "3 piece",
            colors: [],
            sizes: [],
          },
        ],
      },
      "en",
    );
    expect(text).toContain("White Lawn Suit");
    expect(text).toContain("3 piece");
    expect(text).toContain("12 in stock");
    expect(text).toMatch(/Reply with the name/i);
  });
});
