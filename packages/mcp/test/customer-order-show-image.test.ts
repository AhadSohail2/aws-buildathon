import { describe, expect, it } from "vitest";
import {
  extractShowImageProductQuery,
  isShowImageMessage,
} from "../src/customer-order/phrases";
import { reduceCustomerOrder } from "../src/customer-order/reducer";
import {
  emptyDraft,
  type CatalogFacts,
  type SlotExtraction,
} from "../src/customer-order/types";
import type { ShopProduct } from "@crackastore/store";

const product: ShopProduct = {
  id: "p1",
  name: "Blue Kameez",
  sku: "BK-01",
  price: 450_000,
  stock: 5,
  description: "Cotton",
  colors: [],
  sizes: [],
};

function facts(over: Partial<CatalogFacts> = {}): CatalogFacts {
  return {
    storeName: "Noor Textiles",
    blocked: false,
    previousOrder: null,
    pendingProduct: null,
    lineProducts: { p1: product },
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
    intent: "show_image",
    productQuery: null,
    qty: null,
    variant: null,
    name: null,
    city: null,
    address: null,
    source: "phrase",
    ...over,
  };
}

describe("isShowImageMessage", () => {
  it("detects explicit photo requests", () => {
    for (const msg of [
      "photo bhejo",
      "tasveer bhejo",
      "send photo",
      "send me a picture",
      "show image",
      "Blue Kameez ki photo bhejo",
    ]) {
      expect(isShowImageMessage(msg), msg).toBe(true);
    }
  });

  it("does not treat a normal product order as a photo request", () => {
    expect(isShowImageMessage("Blue Kameez")).toBe(false);
    expect(isShowImageMessage("I want 2")).toBe(false);
  });
});

describe("extractShowImageProductQuery", () => {
  it("keeps the product name after stripping photo wording", () => {
    expect(extractShowImageProductQuery("send photo of Blue Kameez")).toBe("blue kameez");
    expect(extractShowImageProductQuery("photo bhejo")).toBeNull();
  });
});

describe("reduceCustomerOrder show_image", () => {
  it("uses the pending product when they ask for a photo", () => {
    const result = reduceCustomerOrder({
      draft: {
        ...emptyDraft("en"),
        pendingProductId: "p1",
        pendingSlot: "qty",
      },
      extraction: extraction(),
      facts: facts({ pendingProduct: product }),
      phone: "+92 300 1234567",
      messageText: "photo bhejo",
    });
    expect(result.brief).toEqual({
      kind: "product_photo",
      productId: "p1",
      productName: "Blue Kameez",
    });
  });

  it("uses a search match when they name a product", () => {
    const result = reduceCustomerOrder({
      draft: emptyDraft("en"),
      extraction: extraction({ productQuery: "Blue Kameez" }),
      facts: facts({
        search: { exact: product, matches: [], suggestions: [] },
      }),
      phone: "+92 300 1234567",
      messageText: "send photo of Blue Kameez",
    });
    expect(result.brief).toEqual({
      kind: "product_photo",
      productId: "p1",
      productName: "Blue Kameez",
    });
  });

  it("asks which product when none is in context", () => {
    const result = reduceCustomerOrder({
      draft: emptyDraft("en"),
      extraction: extraction(),
      facts: facts(),
      phone: "+92 300 1234567",
      messageText: "photo bhejo",
    });
    expect(result.brief).toEqual({ kind: "ask_product_photo" });
  });
});
