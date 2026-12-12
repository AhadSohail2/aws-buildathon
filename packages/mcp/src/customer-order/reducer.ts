import { deliveryFor, matchCity, suggestCity, type ShopProduct } from "@crackastore/store";
import { isBrowseMessage, isSocialMessage } from "./extract";
import {
  matchMoreItemsNo,
  matchMoreItemsYes,
  matchOrderCancel,
  matchOrderConfirm,
  matchReuseNo,
  matchReuseYes,
} from "./phrases";
import type {
  CatalogFacts,
  DraftLine,
  DraftState,
  ReduceResult,
  ReplyBrief,
  SlotExtraction,
} from "./types";
import { emptyDraft } from "./types";

function needsVariant(product: ShopProduct): boolean {
  return (product.colors?.length ?? 0) > 1 || (product.sizes?.length ?? 0) > 1;
}

function defaultVariant(product: ShopProduct): string {
  const color =
    product.colors.length === 1 ? product.colors[0]!.name : product.colors.length === 0 ? null : null;
  const size = product.sizes.length === 1 ? product.sizes[0]! : product.sizes.length === 0 ? null : null;
  if (!needsVariant(product)) {
    return [color, size].filter(Boolean).join(" · ");
  }
  return "";
}

function resolveVariant(product: ShopProduct, raw: string | null | undefined): string | null {
  if (!needsVariant(product)) return defaultVariant(product);
  const text = (raw ?? "").trim();
  if (!text) return null;

  const colors = product.colors.map((c) => c.name);
  const sizes = product.sizes ?? [];
  const bits = text.split(/\s*[·|,/]\s*/).map((s) => s.trim()).filter(Boolean);

  let color: string | null = colors.length === 1 ? colors[0]! : null;
  let size: string | null = sizes.length === 1 ? sizes[0]! : null;

  if (colors.length > 1) {
    const found =
      colors.find((c) => c.toLowerCase() === bits[0]?.toLowerCase()) ??
      colors.find((c) => bits.some((b) => b.toLowerCase() === c.toLowerCase())) ??
      colors.find((c) => text.toLowerCase().includes(c.toLowerCase()));
    if (!found) return null;
    color = found;
  }
  if (sizes.length > 1) {
    const found =
      sizes.find((s) => s.toLowerCase() === bits[bits.length - 1]?.toLowerCase()) ??
      sizes.find((s) => bits.some((b) => b.toLowerCase() === s.toLowerCase())) ??
      sizes.find((s) => text.toLowerCase() === s.toLowerCase());
    if (!found) return null;
    size = found;
  }

  return [color, size].filter(Boolean).join(" · ");
}

function applyDetails(draft: DraftState, extraction: SlotExtraction): DraftState {
  let next = { ...draft };
  if (extraction.name && extraction.name.trim().length >= 2 && extraction.name.trim().length <= 80) {
    next = { ...next, customerName: extraction.name.trim() };
  }
  if (extraction.city?.trim()) {
    const cityInput = extraction.city.trim();
    const cityMatch = matchCity(cityInput);
    if (cityMatch) next = { ...next, cityInput, cityMatch };
  }
  if (extraction.address && extraction.address.trim().length >= 8 && extraction.address.trim().length <= 300) {
    next = { ...next, address: extraction.address.trim() };
  }
  return next;
}

function detailsComplete(draft: DraftState): boolean {
  return Boolean(draft.customerName && draft.cityMatch && draft.address);
}

function linesReady(draft: DraftState): boolean {
  return draft.lines.length > 0 && !draft.pendingProductId;
}

function buildSummary(
  draft: DraftState,
  facts: CatalogFacts,
  phone: string,
): ReplyBrief {
  const lines = draft.lines.map((l) => {
    const p = facts.lineProducts[l.productId] ?? facts.pendingProduct;
    return {
      name: p?.name ?? "Item",
      variant: l.variant,
      qty: l.qty,
      unitPrice: p?.price ?? 0,
    };
  });
  const subtotal = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const deliveryFee = deliveryFor(subtotal, facts.delivery);
  const total = subtotal + deliveryFee;

  if (subtotal < facts.minOrder) {
    return {
      kind: "summary",
      lines,
      subtotal,
      deliveryFee,
      total,
      name: draft.customerName!,
      phone,
      city: draft.cityMatch!,
      address: draft.address!,
      limitError: "min_order",
      limitAmount: facts.minOrder,
    };
  }
  if (total > facts.codLimit) {
    return {
      kind: "summary",
      lines,
      subtotal,
      deliveryFee,
      total,
      name: draft.customerName!,
      phone,
      city: draft.cityMatch!,
      address: draft.address!,
      limitError: "cod_limit",
      limitAmount: facts.codLimit,
    };
  }

  return {
    kind: "summary",
    lines,
    subtotal,
    deliveryFee,
    total,
    name: draft.customerName!,
    phone,
    city: draft.cityMatch!,
    address: draft.address!,
  };
}

function goToDetailsOrSummary(
  draft: DraftState,
  facts: CatalogFacts,
  phone: string,
): ReduceResult {
  if (detailsComplete(draft)) {
    const summary = buildSummary(draft, facts, phone);
    if (summary.kind === "summary" && summary.limitError) {
      return {
        draft: { ...draft, phase: "collecting", pendingSlot: "product" },
        brief: summary,
        shouldPlace: false,
      };
    }
    return {
      draft: { ...draft, phase: "awaiting_confirm", pendingSlot: "confirm" },
      brief: summary,
      shouldPlace: false,
    };
  }

  if (!draft.reuseAsked && facts.previousOrder) {
    return {
      draft: { ...draft, pendingSlot: "reuse_details", reuseAsked: true },
      brief: { kind: "reuse_details", previous: facts.previousOrder },
      shouldPlace: false,
    };
  }

  if (!draft.customerName) {
    return {
      draft: { ...draft, pendingSlot: "name" },
      brief: { kind: "ask_name" },
      shouldPlace: false,
    };
  }
  if (!draft.cityMatch) {
    return {
      draft: { ...draft, pendingSlot: "city" },
      brief: { kind: "ask_city" },
      shouldPlace: false,
    };
  }
  return {
    draft: { ...draft, pendingSlot: "address" },
    brief: { kind: "ask_address" },
    shouldPlace: false,
  };
}

function selectProduct(draft: DraftState, product: ShopProduct, qty: number | null, variantRaw: string | null): ReduceResult {
  if (product.stock <= 0) {
    return {
      draft: { ...draft, pendingProductId: null, pendingVariant: null, pendingSlot: "product" },
      brief: { kind: "out_of_stock", product, alternatives: [] },
      shouldPlace: false,
    };
  }

  let variant = resolveVariant(product, variantRaw ?? draft.pendingVariant);
  if (needsVariant(product) && !variant) {
    return {
      draft: {
        ...draft,
        pendingProductId: product.id,
        pendingVariant: null,
        pendingSlot: "variant",
      },
      brief: { kind: "product_card", product, ask: "variant" },
      shouldPlace: false,
    };
  }
  variant = variant ?? defaultVariant(product);

  if (qty == null) {
    return {
      draft: {
        ...draft,
        pendingProductId: product.id,
        pendingVariant: variant,
        pendingSlot: "qty",
      },
      brief: { kind: "product_card", product, ask: "qty" },
      shouldPlace: false,
    };
  }

  if (qty > product.stock) {
    return {
      draft: {
        ...draft,
        pendingProductId: product.id,
        pendingVariant: variant,
        pendingSlot: "qty",
      },
      brief: { kind: "qty_too_high", product, stock: product.stock },
      shouldPlace: false,
    };
  }

  const line: DraftLine = { productId: product.id, variant, qty };
  const next: DraftState = {
    ...draft,
    lines: [...draft.lines, line],
    pendingProductId: null,
    pendingVariant: null,
    pendingSlot: "more_items",
  };
  return {
    draft: next,
    brief: { kind: "line_added", product, qty, variant },
    shouldPlace: false,
  };
}

const CATALOG_LIMIT = 5;

function catalogProducts(facts: CatalogFacts, excludeId?: string, preferred: ShopProduct[] = []): ShopProduct[] {
  const seen = new Set<string>();
  const out: ShopProduct[] = [];
  for (const product of [...preferred, ...facts.catalog]) {
    if (product.stock <= 0 || product.id === excludeId || seen.has(product.id)) continue;
    seen.add(product.id);
    out.push(product);
    if (out.length >= CATALOG_LIMIT) break;
  }
  return out;
}

function showCatalog(draft: DraftState, facts: CatalogFacts): ReduceResult {
  const products = catalogProducts(facts);
  return {
    draft: { ...draft, pendingSlot: "product" },
    brief: products.length
      ? { kind: "catalog", products }
      : { kind: "no_products", query: "" },
    shouldPlace: false,
  };
}

function handleProductSearch(
  draft: DraftState,
  facts: CatalogFacts,
  query: string,
  qty: number | null,
  variant: string | null,
): ReduceResult {
  const search = facts.search;
  if (!search) {
    return {
      draft: { ...draft, pendingSlot: "product" },
      brief: { kind: "ask_product" },
      shouldPlace: false,
    };
  }

  if (search.exact) {
    if (search.exact.stock <= 0) {
      return {
        draft: { ...draft, pendingSlot: "product" },
        brief: {
          kind: "out_of_stock",
          product: search.exact,
          alternatives: catalogProducts(facts, search.exact.id, [
            ...search.matches,
            ...search.suggestions,
          ]),
        },
        shouldPlace: false,
      };
    }
    return selectProduct(draft, search.exact, qty, variant);
  }

  const inStockMatches = search.matches.filter((p) => p.stock > 0);
  if (inStockMatches.length === 1) {
    return selectProduct(draft, inStockMatches[0]!, qty, variant);
  }
  if (inStockMatches.length > 1) {
    return {
      draft: { ...draft, pendingSlot: "product" },
      brief: {
        kind: "suggestions",
        products: inStockMatches.slice(0, CATALOG_LIMIT),
        query,
        mode: "matches",
      },
      shouldPlace: false,
    };
  }

  const alternatives = catalogProducts(facts, undefined, search.suggestions);
  if (!alternatives.length) {
    return {
      draft: { ...draft, pendingSlot: "product" },
      brief: { kind: "no_products", query },
      shouldPlace: false,
    };
  }

  return {
    draft: { ...draft, pendingSlot: "product" },
    brief: { kind: "suggestions", products: alternatives, query, mode: "alternatives" },
    shouldPlace: false,
  };
}

/**
 * Pure conversation reducer for the WhatsApp customer order flow.
 * Catalog lookups and order placement happen outside; this only updates draft + brief.
 */
export function reduceCustomerOrder(input: {
  draft: DraftState;
  extraction: SlotExtraction;
  facts: CatalogFacts;
  phone: string;
  /** Raw latest message — used for yes/no phrase matching on the current slot. */
  messageText: string;
}): ReduceResult {
  const { extraction, facts, phone, messageText } = input;
  let draft = applyDetails({ ...input.draft, language: input.draft.language }, extraction);

  if (facts.blocked) {
    return { draft, brief: { kind: "blocked" }, shouldPlace: false };
  }

  if (draft.phase === "placed" && draft.orderNumber != null) {
    if (matchOrderConfirm(messageText) || extraction.intent === "confirm") {
      return {
        draft,
        brief: { kind: "placed", orderNumber: draft.orderNumber },
        shouldPlace: false,
      };
    }
    draft = emptyDraft(draft.language);
  }

  if (draft.phase === "cancelled") {
    draft = emptyDraft(draft.language);
  }

  // Soft "nahi" on more_items / reuse must run before hard cancel.
  if (draft.pendingSlot === "more_items") {
    if (matchMoreItemsYes(messageText) || extraction.intent === "more_yes") {
      return {
        draft: { ...draft, pendingSlot: "product" },
        brief: { kind: "ask_product" },
        shouldPlace: false,
      };
    }
    if (matchMoreItemsNo(messageText) || extraction.intent === "more_no") {
      return goToDetailsOrSummary(draft, facts, phone);
    }
    if (extraction.intent === "browse" || isBrowseMessage(messageText)) {
      return showCatalog(draft, facts);
    }
    if (
      (extraction.productQuery || extraction.intent === "product") &&
      !isSocialMessage(messageText) &&
      !(extraction.productQuery && isSocialMessage(extraction.productQuery))
    ) {
      draft = { ...draft, pendingSlot: "product" };
    } else if (!matchOrderCancel(messageText) && extraction.intent !== "cancel") {
      return {
        draft,
        brief: { kind: "ask_more_items" },
        shouldPlace: false,
      };
    }
  }

  if (extraction.intent === "cancel" || matchOrderCancel(messageText)) {
    return {
      draft: { ...draft, phase: "cancelled", pendingSlot: "product" },
      brief: { kind: "cancelled" },
      shouldPlace: false,
    };
  }

  // Confirm only while awaiting confirmation.
  if (draft.phase === "awaiting_confirm" && draft.pendingSlot === "confirm") {
    if (matchOrderConfirm(messageText) || extraction.intent === "confirm") {
      const summary = buildSummary(draft, facts, phone);
      if (summary.kind === "summary" && summary.limitError) {
        return {
          draft: { ...draft, phase: "collecting", pendingSlot: "product" },
          brief: summary,
          shouldPlace: false,
        };
      }
      return {
        draft,
        brief: summary,
        shouldPlace: true,
      };
    }
    if (matchMoreItemsNo(messageText) || extraction.intent === "reject") {
      return {
        draft: { ...draft, phase: "cancelled", pendingSlot: "product" },
        brief: { kind: "cancelled" },
        shouldPlace: false,
      };
    }
    if (extraction.intent === "change" || extraction.name || extraction.city || extraction.address || extraction.qty) {
      draft = applyDetails(draft, extraction);
      if (extraction.qty != null && draft.lines.length) {
        const last = draft.lines[draft.lines.length - 1]!;
        const product = facts.lineProducts[last.productId];
        if (product && extraction.qty >= 1 && extraction.qty <= Math.min(99, product.stock)) {
          draft = {
            ...draft,
            lines: [...draft.lines.slice(0, -1), { ...last, qty: extraction.qty }],
          };
        }
      }
      return goToDetailsOrSummary(draft, facts, phone);
    }
    // Re-show summary once; do not place.
    return {
      draft,
      brief: buildSummary(draft, facts, phone),
      shouldPlace: false,
    };
  }

  // Slot-specific handling
  if (draft.pendingSlot === "reuse_details" && facts.previousOrder) {
    if (matchReuseYes(messageText)) {
      draft = {
        ...draft,
        customerName: facts.previousOrder.name,
        cityInput: facts.previousOrder.city,
        cityMatch: matchCity(facts.previousOrder.city) ?? facts.previousOrder.city,
        address: facts.previousOrder.address,
      };
      return goToDetailsOrSummary(draft, facts, phone);
    }
    if (matchReuseNo(messageText)) {
      return {
        draft: { ...draft, pendingSlot: "name" },
        brief: { kind: "ask_name" },
        shouldPlace: false,
      };
    }
    return {
      draft,
      brief: { kind: "reuse_details", previous: facts.previousOrder },
      shouldPlace: false,
    };
  }

  if (draft.pendingSlot === "variant" && draft.pendingProductId && facts.pendingProduct) {
    const variant = resolveVariant(facts.pendingProduct, extraction.variant ?? messageText);
    if (!variant) {
      return {
        draft,
        brief: { kind: "ask_variant", product: facts.pendingProduct },
        shouldPlace: false,
      };
    }
    return selectProduct(draft, facts.pendingProduct, extraction.qty, variant);
  }

  if (draft.pendingSlot === "qty" && draft.pendingProductId && facts.pendingProduct) {
    const qty = extraction.qty;
    if (qty == null) {
      return {
        draft,
        brief: {
          kind: "ask_qty",
          product: facts.pendingProduct,
          variant: draft.pendingVariant ?? "",
        },
        shouldPlace: false,
      };
    }
    return selectProduct(draft, facts.pendingProduct, qty, draft.pendingVariant);
  }

  if (draft.pendingSlot === "name") {
    if (draft.customerName) return goToDetailsOrSummary(draft, facts, phone);
    // Treat whole message as name when slot is name and no structured name.
    const name = extraction.name ?? (messageText.trim().length >= 2 ? messageText.trim().slice(0, 80) : null);
    if (name && name.length >= 2) {
      draft = { ...draft, customerName: name };
      return goToDetailsOrSummary(draft, facts, phone);
    }
    return { draft, brief: { kind: "ask_name" }, shouldPlace: false };
  }

  if (draft.pendingSlot === "city") {
    if (draft.cityMatch) return goToDetailsOrSummary(draft, facts, phone);
    const cityInput = (extraction.city ?? messageText).trim();
    const cityMatch = matchCity(cityInput);
    if (cityMatch) {
      draft = { ...draft, cityInput, cityMatch };
      return goToDetailsOrSummary(draft, facts, phone);
    }
    return {
      draft,
      brief: { kind: "ask_city", suggestion: suggestCity(cityInput) },
      shouldPlace: false,
    };
  }

  if (draft.pendingSlot === "address") {
    if (draft.address) return goToDetailsOrSummary(draft, facts, phone);
    const address = (extraction.address ?? messageText).trim();
    if (address.length >= 8 && address.length <= 300) {
      draft = { ...draft, address };
      return goToDetailsOrSummary(draft, facts, phone);
    }
    if (address.length > 0 && address.length < 8) {
      return { draft, brief: { kind: "address_too_thin" }, shouldPlace: false };
    }
    return { draft, brief: { kind: "ask_address" }, shouldPlace: false };
  }

  // Hello / thanks while choosing a product is a greeting, never a catalog miss.
  if (
    draft.pendingSlot === "product" &&
    !draft.pendingProductId &&
    (isSocialMessage(messageText) ||
      extraction.intent === "greeting" ||
      (extraction.productQuery != null && isSocialMessage(extraction.productQuery)))
  ) {
    return {
      draft: { ...draft, pendingSlot: "product" },
      brief: draft.lines.length
        ? { kind: "ask_product" }
        : { kind: "greeting", storeName: facts.storeName },
      shouldPlace: false,
    };
  }

  if (
    (extraction.intent === "browse" || isBrowseMessage(messageText)) &&
    draft.pendingSlot === "product" &&
    !draft.pendingProductId
  ) {
    return showCatalog(draft, facts);
  }

  // Search only when they actually named or asked for a product.
  const productQuery = extraction.productQuery?.trim() || null;
  if (
    extraction.intent === "product" &&
    productQuery &&
    !isSocialMessage(messageText) &&
    !isSocialMessage(productQuery)
  ) {
    return handleProductSearch(draft, facts, productQuery, extraction.qty, extraction.variant);
  }

  if (extraction.intent === "greeting" || (!linesReady(draft) && !messageText.trim())) {
    return {
      draft: { ...draft, pendingSlot: "product" },
      brief: { kind: "greeting", storeName: facts.storeName },
      shouldPlace: false,
    };
  }

  if (extraction.intent === "unrelated") {
    return {
      draft,
      brief: {
        kind: "unrelated",
        note: pickUnrelatedNote(draft),
      },
      shouldPlace: false,
    };
  }

  // If we somehow have everything, show summary.
  if (linesReady(draft) && detailsComplete(draft)) {
    return goToDetailsOrSummary(draft, facts, phone);
  }

  if (!draft.lines.length && !draft.pendingProductId) {
    return {
      draft: { ...draft, pendingSlot: "product" },
      brief:
        !messageText.trim() || isSocialMessage(messageText)
          ? { kind: "greeting", storeName: facts.storeName }
          : { kind: "ask_product" },
      shouldPlace: false,
    };
  }

  return goToDetailsOrSummary(draft, facts, phone);
}

function pickUnrelatedNote(draft: DraftState): string | undefined {
  if (draft.pendingSlot === "confirm") return undefined;
  if (draft.pendingSlot === "qty") return undefined;
  return undefined;
}

/** After a successful placeCodOrder, mark the draft placed. */
export function markDraftPlaced(draft: DraftState, orderId: string, orderNumber: number): DraftState {
  return {
    ...draft,
    phase: "placed",
    orderId,
    orderNumber,
    pendingSlot: "confirm",
  };
}
