import { describe, expect, it } from "vitest";
import { dirOf, t } from "./messages";

describe("storefront messages", () => {
  it("substitutes placeholders", () => {
    expect(t("en", "addToCart", { price: "Rs 6,450" })).toBe("Add to cart · Rs 6,450");
    expect(t("ur", "addToCart", { price: "Rs 6,450" })).toBe("بیگ میں ڈالیں · Rs 6,450");
  });

  it("keeps unknown placeholders visible instead of dropping them", () => {
    expect(t("en", "onlyLeft")).toBe("Only {n} left");
  });

  it("maps Urdu to right-to-left", () => {
    expect(dirOf("ur")).toBe("rtl");
    expect(dirOf("en")).toBe("ltr");
  });
});
