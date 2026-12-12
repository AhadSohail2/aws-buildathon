import { describe, expect, it } from "vitest";
import { reduceCustomerOrder, markDraftPlaced } from "../src/customer-order/reducer";
import { emptyDraft, type CatalogFacts, type SlotExtraction, type DraftState } from "../src/customer-order/types";
import type { ShopProduct } from "@crackastore/store";

const product: ShopProduct = {
  id: "p1",
  name: "White Lawn Suit",
  sku: "WLS-01",
  price: 345_000,
  stock: 12,
  description: "3 piece",
  colors: [],
  sizes: [],
};

const variantProduct: ShopProduct = {
  ...product,
  id: "p2",
  name: "Kurta",
  sku: "K-01",
  colors: [
    { name: "Black" },
    { name: "White" },
  ],
  sizes: ["M", "L"],
};

const sampleOrder = {
  number: 4810,
  status: "booked",
  packed: true,
  trackingNo: "TRK-4810",
  customerName: "Noor Fatima",
  city: "Lahore",
  eta: null,
  lines: [{ name: "White Lawn Suit", variant: "", qty: 1 }],
};

function facts(over: Partial<CatalogFacts> = {}): CatalogFacts {
  return {
    storeName: "Noor Textiles",
    blocked: false,
    previousOrder: null,
    pendingProduct: null,
    lineProducts: { p1: product, p2: variantProduct },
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
    intent: "product",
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

describe("reduceCustomerOrder", () => {
  it("greets even when a search result was attached for the same turn", () => {
    const result = reduceCustomerOrder({
      draft: emptyDraft("en"),
      extraction: extraction({ intent: "greeting" }),
      facts: facts({
        search: { exact: null, matches: [], suggestions: [] },
      }),
      phone: "+92 300 1234567",
      messageText: "hello",
    });
    expect(result.brief.kind).toBe("greeting");
  });

  it("does not treat hello as a missing product when the extractor mislabels it", () => {
    const result = reduceCustomerOrder({
      draft: emptyDraft("en"),
      extraction: extraction({ intent: "product", productQuery: "hello" }),
      facts: facts({
        search: { exact: null, matches: [], suggestions: [] },
      }),
      phone: "+92 300 1234567",
      messageText: "hello",
    });
    expect(result.brief.kind).toBe("greeting");
  });

  it("asks what they want instead of searching an unrelated message", () => {
    const result = reduceCustomerOrder({
      draft: emptyDraft("en"),
      extraction: extraction({ intent: "unrelated" }),
      facts: facts({
        search: { exact: null, matches: [], suggestions: [] },
      }),
      phone: "+92 300 1234567",
      messageText: "what is the weather",
    });
    expect(result.brief.kind).toBe("unrelated");
  });

  it("lists in-stock products when the customer asks what is available", () => {
    const featured = [
      product,
      { ...product, id: "p3", name: "Blue Lawn", stock: 4, description: "2 piece" },
    ];
    const result = reduceCustomerOrder({
      draft: emptyDraft("en"),
      extraction: extraction({ intent: "browse" }),
      facts: facts({ catalog: featured }),
      phone: "+92 300 1234567",
      messageText: "what do you have",
    });
    expect(result.brief.kind).toBe("catalog");
    if (result.brief.kind === "catalog") {
      expect(result.brief.products.map((p) => p.name)).toEqual(["White Lawn Suit", "Blue Lawn"]);
    }
  });

  it("offers in-stock alternatives when the named product is missing", () => {
    const featured = [
      product,
      { ...product, id: "p3", name: "Blue Lawn", stock: 4 },
    ];
    const result = reduceCustomerOrder({
      draft: emptyDraft("en"),
      extraction: extraction({ intent: "product", productQuery: "denim jacket" }),
      facts: facts({
        search: { exact: null, matches: [], suggestions: [] },
        catalog: featured,
      }),
      phone: "+92 300 1234567",
      messageText: "denim jacket",
    });
    expect(result.brief.kind).toBe("suggestions");
    if (result.brief.kind === "suggestions") {
      expect(result.brief.mode).toBe("alternatives");
      expect(result.brief.products).toHaveLength(2);
      expect(result.brief.query).toBe("denim jacket");
    }
  });

  it("greets when the customer says salam", () => {
    const result = reduceCustomerOrder({
      draft: emptyDraft("roman_ur"),
      extraction: extraction({ intent: "greeting" }),
      facts: facts(),
      phone: "+92 300 1234567",
      messageText: "salam",
    });
    expect(result.brief.kind).toBe("greeting");
    expect(result.draft.pendingSlot).toBe("product");
  });

  it("selects an exact in-stock product and asks for qty", () => {
    const result = reduceCustomerOrder({
      draft: emptyDraft("roman_ur"),
      extraction: extraction({ intent: "product", productQuery: "White Lawn Suit" }),
      facts: facts({
        search: { exact: product, matches: [], suggestions: [] },
      }),
      phone: "+92 300 1234567",
      messageText: "White Lawn Suit",
    });
    expect(result.brief.kind).toBe("product_card");
    if (result.brief.kind === "product_card") expect(result.brief.ask).toBe("qty");
    expect(result.draft.pendingProductId).toBe("p1");
    expect(result.draft.pendingSlot).toBe("qty");
  });

  it("skips filled slots and reaches summary after qty + details in one go", () => {
    let draft: DraftState = emptyDraft("roman_ur");
    const afterProduct = reduceCustomerOrder({
      draft,
      extraction: extraction({
        intent: "product",
        productQuery: "White Lawn Suit",
        qty: 2,
        name: "Ali Khan",
        city: "Lahore",
        address: "House 12 Street 4 Model Town",
      }),
      facts: facts({
        search: { exact: product, matches: [], suggestions: [] },
      }),
      phone: "+92 300 1234567",
      messageText: "2 White Lawn Suit, Ali Khan, Lahore, House 12 Street 4 Model Town",
    });
    // Line added → more_items first
    expect(afterProduct.brief.kind).toBe("line_added");
    draft = afterProduct.draft;

    const afterMore = reduceCustomerOrder({
      draft,
      extraction: extraction({ intent: "more_no" }),
      facts: facts(),
      phone: "+92 300 1234567",
      messageText: "nahi",
    });
    expect(afterMore.brief.kind).toBe("summary");
    expect(afterMore.draft.phase).toBe("awaiting_confirm");
    expect(afterMore.shouldPlace).toBe(false);
  });

  it("places only when confirming in awaiting_confirm", () => {
    const draft: DraftState = {
      ...emptyDraft("roman_ur"),
      phase: "awaiting_confirm",
      pendingSlot: "confirm",
      lines: [{ productId: "p1", variant: "", qty: 1 }],
      customerName: "Ali",
      cityInput: "Lahore",
      cityMatch: "Lahore",
      address: "House 12 Street 4 Model Town",
    };
    const no = reduceCustomerOrder({
      draft,
      extraction: extraction({ intent: "product", productQuery: "hello" }),
      facts: facts(),
      phone: "+92 300 1234567",
      messageText: "maybe later",
    });
    expect(no.shouldPlace).toBe(false);

    const yes = reduceCustomerOrder({
      draft,
      extraction: extraction({ intent: "confirm" }),
      facts: facts(),
      phone: "+92 300 1234567",
      messageText: "haan",
    });
    expect(yes.shouldPlace).toBe(true);
  });

  it("cancels from a collecting state", () => {
    const result = reduceCustomerOrder({
      draft: emptyDraft("roman_ur"),
      extraction: extraction({ intent: "cancel" }),
      facts: facts(),
      phone: "+92 300 1234567",
      messageText: "cancel",
    });
    expect(result.brief.kind).toBe("cancelled");
    expect(result.draft.phase).toBe("cancelled");
  });

  it("reports out of stock for an exact match with zero stock", () => {
    const result = reduceCustomerOrder({
      draft: emptyDraft("roman_ur"),
      extraction: extraction({ intent: "product", productQuery: "White Lawn Suit" }),
      facts: facts({
        search: {
          exact: { ...product, stock: 0 },
          matches: [],
          suggestions: [{ ...product, id: "p3", name: "Blue Lawn", stock: 4 }],
        },
      }),
      phone: "+92 300 1234567",
      messageText: "White Lawn Suit",
    });
    expect(result.brief.kind).toBe("out_of_stock");
  });

  it("asks for variant when the product has options", () => {
    const result = reduceCustomerOrder({
      draft: emptyDraft("roman_ur"),
      extraction: extraction({ intent: "product", productQuery: "Kurta" }),
      facts: facts({
        search: { exact: variantProduct, matches: [], suggestions: [] },
      }),
      phone: "+92 300 1234567",
      messageText: "Kurta",
    });
    expect(result.draft.pendingSlot).toBe("variant");
    expect(result.brief.kind).toBe("product_card");
  });

  it("rejects qty above stock", () => {
    const draft: DraftState = {
      ...emptyDraft("roman_ur"),
      pendingProductId: "p1",
      pendingVariant: "",
      pendingSlot: "qty",
    };
    const result = reduceCustomerOrder({
      draft,
      extraction: extraction({ intent: "details", qty: 99 }),
      facts: facts({ pendingProduct: product }),
      phone: "+92 300 1234567",
      messageText: "99",
    });
    expect(result.brief.kind).toBe("qty_too_high");
  });

  it("blocks COD for blocked customers", () => {
    const result = reduceCustomerOrder({
      draft: emptyDraft("roman_ur"),
      extraction: extraction({ intent: "greeting" }),
      facts: facts({ blocked: true }),
      phone: "+92 300 1234567",
      messageText: "salam",
    });
    expect(result.brief.kind).toBe("blocked");
  });

  it("returns order status on the first track ask", () => {
    const result = reduceCustomerOrder({
      draft: emptyDraft("en"),
      extraction: extraction({ intent: "track_status" }),
      facts: facts({ latestOrder: sampleOrder }),
      phone: "+92 300 1234567",
      messageText: "where is my order",
    });
    expect(result.brief).toEqual({ kind: "order_status", order: sampleOrder });
    expect(result.draft.statusShownCount).toBe(1);
    expect(result.shouldEscalateOwner).toBeFalsy();
  });

  it("offers the owner after a second track ask, then escalates on yes", () => {
    const first = reduceCustomerOrder({
      draft: emptyDraft("roman_ur"),
      extraction: extraction({ intent: "track_status" }),
      facts: facts({ latestOrder: sampleOrder }),
      phone: "+92 300 1234567",
      messageText: "mera order kahan hai",
    });
    expect(first.brief.kind).toBe("order_status");

    const insist = reduceCustomerOrder({
      draft: first.draft,
      extraction: extraction({ intent: "track_status" }),
      facts: facts({ latestOrder: sampleOrder }),
      phone: "+92 300 1234567",
      messageText: "order status",
    });
    expect(insist.brief.kind).toBe("offer_owner");
    expect(insist.draft.awaitingOwnerOffer).toBe(true);

    const yes = reduceCustomerOrder({
      draft: insist.draft,
      extraction: extraction({ intent: "confirm" }),
      facts: facts({ latestOrder: sampleOrder }),
      phone: "+92 300 1234567",
      messageText: "haan",
    });
    expect(yes.brief.kind).toBe("escalated_owner");
    expect(yes.shouldEscalateOwner).toBe(true);
    expect(yes.draft.awaitingOwnerOffer).toBe(false);
  });

  it("tracks status after place without wiping the placed draft", () => {
    const draft = markDraftPlaced(emptyDraft("en"), "ord1", 4810);
    const result = reduceCustomerOrder({
      draft,
      extraction: extraction({ intent: "track_status" }),
      facts: facts({ latestOrder: sampleOrder }),
      phone: "+92 300 1234567",
      messageText: "track my order",
    });
    expect(result.brief.kind).toBe("order_status");
    expect(result.draft.phase).toBe("placed");
    expect(result.draft.orderNumber).toBe(4810);
  });

  it("thanks again after place without creating another order", () => {
    const draft = markDraftPlaced(emptyDraft("roman_ur"), "ord1", 1042);
    const result = reduceCustomerOrder({
      draft,
      extraction: extraction({ intent: "confirm" }),
      facts: facts(),
      phone: "+92 300 1234567",
      messageText: "ok",
    });
    expect(result.shouldPlace).toBe(false);
    expect(result.brief).toEqual({ kind: "placed", orderNumber: 1042 });
  });

  it("offers to reuse a previous delivery profile", () => {
    const draft: DraftState = {
      ...emptyDraft("roman_ur"),
      lines: [{ productId: "p1", variant: "", qty: 1 }],
      pendingSlot: "more_items",
    };
    const afterNo = reduceCustomerOrder({
      draft,
      extraction: extraction({ intent: "more_no" }),
      facts: facts({
        previousOrder: {
          name: "Ali",
          city: "Lahore",
          address: "House 12 Street 4 Model Town",
        },
      }),
      phone: "+92 300 1234567",
      messageText: "bas",
    });
    expect(afterNo.brief.kind).toBe("reuse_details");
    expect(afterNo.draft.pendingSlot).toBe("reuse_details");

    const reused = reduceCustomerOrder({
      draft: afterNo.draft,
      extraction: extraction({ intent: "confirm" }),
      facts: facts({
        previousOrder: {
          name: "Ali",
          city: "Lahore",
          address: "House 12 Street 4 Model Town",
        },
      }),
      phone: "+92 300 1234567",
      messageText: "haan",
    });
    expect(reused.brief.kind).toBe("summary");
    expect(reused.draft.customerName).toBe("Ali");
    expect(reused.draft.cityMatch).toBe("Lahore");
  });
});
