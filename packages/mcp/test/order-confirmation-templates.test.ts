import { describe, expect, it } from "vitest";
import {
  buildConfirmedMessage,
  buildInitialConfirmationMessage,
  buildQuestionAnswer,
  buildReminderMessage,
} from "../src/order-confirmation/templates";
import type { Order } from "@crackastore/store";

const order = {
  number: 1001,
  deliveryFee: 20000,
  customer: {
    name: "Hira",
    phone: "+92 300 1234567",
    city: "Lahore",
    address: "House 12, Street 4",
    history: { delivered: 0, returned: 0, refused: 0 },
  },
  lines: [
    {
      productId: "p1",
      name: "Lawn Suit",
      variant: "Default",
      sku: "LS-1",
      qty: 2,
      unitPrice: 250000,
      art: { base: "#000", stripe: "#fff" },
    },
  ],
} satisfies Pick<Order, "number" | "lines" | "deliveryFee" | "customer">;

describe("confirmation templates", () => {
  it("builds a polite English initial message with order facts", () => {
    const text = buildInitialConfirmationMessage({ storeName: "Noor Textiles", order });
    expect(text).toContain("Hello Hira");
    expect(text).toContain("#1001");
    expect(text).toContain("Lawn Suit");
    expect(text).toContain("House 12, Street 4");
    expect(text).toMatch(/Cash on Delivery/i);
    expect(text).toMatch(/Reply YES/i);
    expect(text).not.toMatch(/Barah-e-karam|Assalam o alaikum/i);
  });

  it("builds language-specific confirm and reminder copy", () => {
    expect(buildConfirmedMessage({ storeName: "Noor", order }, "en", false)).toContain("Thank you");
    expect(buildConfirmedMessage({ storeName: "Noor", order }, "roman_ur", false)).toContain("Shukriya");
    expect(buildConfirmedMessage({ storeName: "Noor", order }, "ur", true)).toContain("تیاری");
    expect(buildReminderMessage({ storeName: "Noor", order }, "roman_ur")).toContain("pending");
  });

  it("answers factual questions from the order only", () => {
    const total = buildQuestionAnswer({ storeName: "Noor", order }, "en", "total");
    expect(total).toContain("Cash on Delivery");
    expect(total).toContain("1001");
    expect(buildQuestionAnswer({ storeName: "Noor", order }, "en", "other")).toBeNull();
    const hold = buildQuestionAnswer({ storeName: "Noor", order }, "en", "hold");
    expect(hold).toContain("not confirmed yet");
    expect(hold).toMatch(/Reply YES/i);
    expect(hold).toMatch(/packed/i);
  });
});
