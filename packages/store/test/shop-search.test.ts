import { describe, expect, it } from "vitest";
import { scoreShopProduct, tokenizeShopQuery } from "../src/shop-search";

describe("tokenizeShopQuery", () => {
  it("keeps product words and drops Roman Urdu / English filler", () => {
    expect(tokenizeShopQuery("mujhe white lawn suit chahiye")).toEqual([
      "white",
      "lawn",
      "suit",
    ]);
  });

  it("returns empty for stopwords-only phrases", () => {
    expect(tokenizeShopQuery("order chahiye please")).toEqual([]);
  });
});

describe("scoreShopProduct", () => {
  const product = {
    name: "White Lawn Suit",
    sku: "WLS-01",
    collection: "Lawn",
    tags: ["summer"],
    description: "3 piece embroidered",
  };

  it("scores name hits higher than description hits", () => {
    const nameScore = scoreShopProduct(product, ["white", "lawn"]);
    const descScore = scoreShopProduct(product, ["embroidered"]);
    expect(nameScore).toBeGreaterThan(descScore);
    expect(nameScore).toBeGreaterThan(0);
  });

  it("requires every term to match", () => {
    expect(scoreShopProduct(product, ["white", "denim"])).toBe(0);
  });

  it("ranks a name match above a tag-only match", () => {
    const byName = scoreShopProduct(product, ["lawn"]);
    const byTag = scoreShopProduct(
      { ...product, name: "Other", tags: ["lawn"] },
      ["lawn"],
    );
    expect(byName).toBeGreaterThan(byTag);
  });
});
