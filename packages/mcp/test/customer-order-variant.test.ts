import { describe, expect, it } from "vitest";
import { resolveVariant, scoreOptionMatch } from "../src/customer-order/variant";
import { reduceCustomerOrder } from "../src/customer-order/reducer";
import { emptyDraft, type CatalogFacts, type SlotExtraction } from "../src/customer-order/types";
import type { ShopProduct } from "@crackastore/store";

const product: ShopProduct = {
  id: "p2",
  name: "Kurta",
  sku: "K-01",
  price: 249_000,
  stock: 10,
  description: "Soft cotton",
  colors: [{ name: "Teal" }, { name: "White" }],
  sizes: ["Regular", "Large"],
};

function facts(over: Partial<CatalogFacts> = {}): CatalogFacts {
  return {
    storeName: "Noor Textiles",
    blocked: false,
    previousOrder: null,
    pendingProduct: product,
    lineProducts: { p2: product },
    search: null,
    catalog: [],
    delivery: { fee: 15_000, freeOver: 500_000 },
    minOrder: 0,
    codLimit: 50_000_000,
    latestOrder: null,
    ...over,
  };
}

function extraction(over: Partial<SlotExtraction> = {}): SlotExtraction {
  return {
    intent: "details",
    productQuery: null,
    qty: null,
    variant: null,
    name: null,
    city: null,
    address: null,
    source: "fallback",
    ...over,
  };
}

describe("resolveVariant", () => {
  it("matches colour and size from a loose free-text reply", () => {
    expect(resolveVariant(product, "teal regular")).toBe("Teal · Regular");
    expect(resolveVariant(product, "TEAL, LARGE")).toBe("Teal · Large");
    expect(resolveVariant(product, "white / regular")).toBe("White · Regular");
  });

  it("tolerates small typos and case differences", () => {
    expect(resolveVariant(product, "teal regualr")).toBe("Teal · Regular");
    expect(resolveVariant(product, "Whit Large")).toBe("White · Large");
    expect(scoreOptionMatch("regualr", "Regular")).toBeGreaterThan(0);
  });

  it("returns null when a required option is missing", () => {
    expect(resolveVariant(product, "teal")).toBeNull();
    expect(resolveVariant(product, "purple regular")).toBeNull();
  });
});

describe("variant slot in reduceCustomerOrder", () => {
  it("accepts teal regular and asks for quantity", () => {
    const draft = {
      ...emptyDraft("en"),
      pendingProductId: "p2",
      pendingSlot: "variant" as const,
    };
    const result = reduceCustomerOrder({
      draft,
      extraction: extraction({ intent: "details", variant: "teal regular" }),
      facts: facts(),
      phone: "+92 300 1234567",
      messageText: "teal regular",
    });
    expect(result.draft.pendingSlot).toBe("qty");
    expect(result.draft.pendingVariant).toBe("Teal · Regular");
    expect(result.brief.kind).toBe("product_card");
    if (result.brief.kind === "product_card") expect(result.brief.ask).toBe("qty");
  });
});
