import { describe, expect, it } from "vitest";
import { deriveSkuFromName, slugifyProductName, MANUAL_STOCK_REASONS } from "../src/catalog";

describe("slugifyProductName", () => {
  it("builds a URL slug from a name", () => {
    expect(slugifyProductName("Blue Kameez")).toBe("blue-kameez");
  });
});

describe("deriveSkuFromName", () => {
  it("builds an uppercase SKU from a name", () => {
    expect(deriveSkuFromName("Blue Kameez")).toBe("BLUE-KAMEEZ");
  });

  it("falls back when the name has no letters", () => {
    expect(deriveSkuFromName("***")).toMatch(/^P?[-A-Z0-9]/);
  });
});

describe("MANUAL_STOCK_REASONS", () => {
  it("matches the product-page allowlist", () => {
    expect([...MANUAL_STOCK_REASONS]).toEqual(["received", "correction", "damaged", "returned"]);
  });
});
