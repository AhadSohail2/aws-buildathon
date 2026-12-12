import type {
  ConfirmationLanguage,
  CustomerOrderDraftPhase,
  CustomerOrderPendingSlot,
} from "@crackastore/db";
import type { SearchShopProductsResult, ShopProduct } from "@crackastore/store";

export type CustomerLanguage = ConfirmationLanguage;

export type DraftLine = {
  productId: string;
  variant: string;
  qty: number;
};

/** In-memory draft used by the pure reducer. */
export type DraftState = {
  phase: CustomerOrderDraftPhase;
  language: CustomerLanguage | null;
  lines: DraftLine[];
  pendingProductId: string | null;
  pendingVariant: string | null;
  customerName: string | null;
  cityInput: string | null;
  cityMatch: string | null;
  address: string | null;
  pendingSlot: CustomerOrderPendingSlot;
  orderId: string | null;
  /** Set after a successful place for thank-you / retry replies. */
  orderNumber: number | null;
  /** Asked once whether to reuse a prior delivery profile. */
  reuseAsked: boolean;
  /** How many times we already showed order status this draft. */
  statusShownCount: number;
  /** Waiting for yes/no on talking to the store owner after status insist. */
  awaitingOwnerOffer: boolean;
};

export type ExtractionIntent =
  | "greeting"
  | "browse"
  | "product"
  | "details"
  | "confirm"
  | "reject"
  | "cancel"
  | "change"
  | "unrelated"
  | "more_yes"
  | "more_no"
  | "track_status"
  | "show_image";

/** Latest parcel facts for status / owner-escalation replies. */
export type OrderStatusFact = {
  number: number;
  status: string;
  packed: boolean;
  trackingNo: string | null;
  customerName: string;
  city: string;
  eta: string | null;
  lines: Array<{ name: string; variant: string; qty: number }>;
};

export type SlotExtraction = {
  intent: ExtractionIntent;
  productQuery: string | null;
  qty: number | null;
  variant: string | null;
  name: string | null;
  city: string | null;
  address: string | null;
  source: "phrase" | "model" | "fallback";
};

export type CatalogFacts = {
  storeName: string;
  blocked: boolean;
  previousOrder: { name: string; city: string; address: string } | null;
  /** Live product for pendingProductId, when known. */
  pendingProduct: ShopProduct | null;
  /** Products for draft lines (id → product). */
  lineProducts: Record<string, ShopProduct>;
  search: SearchShopProductsResult | null;
  /** In-stock products to show for browse, or as alternatives. */
  catalog: ShopProduct[];
  delivery: { fee: number; freeOver: number };
  minOrder: number;
  codLimit: number;
  /** Most recent order for this phone, when any. */
  latestOrder: OrderStatusFact | null;
};

export type ReplyBrief =
  | { kind: "greeting"; storeName: string }
  | { kind: "blocked" }
  | { kind: "ask_product" }
  | {
      kind: "product_card";
      product: ShopProduct;
      ask: "qty" | "variant";
    }
  | {
      kind: "out_of_stock";
      product: ShopProduct;
      alternatives: ShopProduct[];
    }
  | { kind: "catalog"; products: ShopProduct[] }
  | { kind: "suggestions"; products: ShopProduct[]; query: string; mode: "matches" | "alternatives" }
  | { kind: "no_products"; query: string }
  | { kind: "ask_variant"; product: ShopProduct }
  | { kind: "ask_qty"; product: ShopProduct; variant: string }
  | { kind: "qty_too_high"; product: ShopProduct; stock: number }
  | { kind: "line_added"; product: ShopProduct; qty: number; variant: string }
  | { kind: "ask_more_items" }
  | {
      kind: "reuse_details";
      previous: { name: string; city: string; address: string };
    }
  | { kind: "ask_name" }
  | { kind: "ask_city"; suggestion?: string | null }
  | { kind: "ask_address" }
  | { kind: "address_too_thin" }
  | {
      kind: "summary";
      lines: Array<{ name: string; variant: string; qty: number; unitPrice: number }>;
      subtotal: number;
      deliveryFee: number;
      total: number;
      name: string;
      phone: string;
      city: string;
      address: string;
      limitError?: "min_order" | "cod_limit";
      limitAmount?: number;
    }
  | { kind: "placed"; orderNumber: number }
  | { kind: "cancelled" }
  | { kind: "stale_reset" }
  | { kind: "unrelated"; note?: string }
  | { kind: "type_text" }
  | { kind: "error"; message: string }
  | { kind: "order_status"; order: OrderStatusFact }
  | { kind: "no_order_status" }
  | { kind: "offer_owner"; order: OrderStatusFact | null }
  | { kind: "escalated_owner" }
  | { kind: "owner_declined" }
  | {
      kind: "product_photo";
      productId: string;
      productName: string;
    }
  | { kind: "product_photo_missing"; productName: string }
  | { kind: "ask_product_photo"; matches?: string[] };

export type ReduceResult = {
  draft: DraftState;
  brief: ReplyBrief;
  /** When true, runner should call placeCodOrder then set orderId/number. */
  shouldPlace: boolean;
  /** When true, runner should WhatsApp the store owner with escalate details. */
  shouldEscalateOwner?: boolean;
};

export const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

export function emptyDraft(language: CustomerLanguage | null = null): DraftState {
  return {
    phase: "collecting",
    language,
    lines: [],
    pendingProductId: null,
    pendingVariant: null,
    customerName: null,
    cityInput: null,
    cityMatch: null,
    address: null,
    pendingSlot: "product",
    orderId: null,
    orderNumber: null,
    reuseAsked: false,
    statusShownCount: 0,
    awaitingOwnerOffer: false,
  };
}
