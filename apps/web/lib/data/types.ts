import type { OrderConfirmationStatus } from "@crackastore/db";
import type { OrderConfirmationSummary } from "@crackastore/store";
import type { CourierId, ParcelStatus, ProductStatus, StoreTheme } from "@crackastore/ui";
import type { DateRange, OrderView } from "../orders/status";

/** All money fields are integer paisa. All timestamps are ISO-8601 strings. */

export type TenantId = string;

export interface Tenant {
  id: TenantId;
  slug: string;
  name: string;
  /** Platform subdomain host, e.g. noortextiles.crackastore.com */
  host: string;
  /** Short storefront wordmark shown in the header. */
  brand: string;
  theme: StoreTheme;
  plan: { name: string; ordersUsed: number; ordersLimit: number };
  /** Flat delivery fee and free-delivery threshold (paisa). */
  delivery: { fee: number; freeOver: number };
  settings: StoreSettings;
}

export interface StoreSettings {
  whatsapp: string | null;
  currency: "PKR" | "AED" | "SAR";
  /** Storefront language; "ur" renders right-to-left. */
  language: "en" | "ur";
  /** Paisa; 0 = no minimum. */
  minOrder: number;
  /** Largest COD total accepted, paisa. */
  codLimit: number;
  notifyNewOrder: boolean;
  notifyDailySummary: boolean;
}

/** Placeholder product artwork until real images are uploaded (merchant data). */
export interface ProductArt {
  base: string;
  stripe: string;
}

export interface ProductOption {
  name: string;
  hex: string;
  art: ProductArt;
}

export interface ProductImage {
  /** Storage key without width suffix. */
  key: string;
  width: number;
  height: number;
  alt: string;
}

export interface Product {
  id: string;
  tenantId: TenantId;
  slug: string;
  name: string;
  sku: string;
  status: ProductStatus;
  variantCount: number;
  stock: number;
  /** Stock at or below this is "low". */
  lowStockAt: number;
  price: number;
  compareAtPrice?: number;
  costPrice?: number;
  description: string;
  images: ProductImage[];
  weightGrams: number;
  tags: string[];
  sold30d: number;
  art: ProductArt;
  colors: ProductOption[];
  sizes: string[];
  collection: string;
  createdAt: string;
  updatedAt?: string;
  barcode?: string;
  seoTitle?: string;
  seoDescription?: string;
}

export type InventoryReason = "received" | "correction" | "damaged" | "returned" | "sold" | "cancelled" | "imported";

export interface InventoryEvent {
  id: string;
  delta: number;
  stockAfter: number;
  reason: InventoryReason;
  note?: string;
  actor?: string;
  orderNumber?: number;
  at: string;
}

/** One order that included a product (product page "Recent orders"). */
export interface ProductOrder {
  number: number;
  placedAt: string;
  customer: string;
  qty: number;
  variant: string;
  status: Order["status"];
  packed: boolean;
  confirmationStatus: OrderConfirmationStatus;
}

export type ProductView = "all" | "active" | "draft" | "low" | "out";
export type ProductSort = "newest" | "oldest" | "name" | "price_desc" | "price_asc" | "stock_asc" | "stock_desc" | "best";

export interface ProductFilter {
  view?: ProductView;
  q?: string;
  collection?: string;
  sort?: ProductSort;
}

export interface Customer {
  name: string;
  phone: string;
  city: string;
  address: string;
  history: { delivered: number; returned: number; refused: number };
}

export interface OrderLine {
  productId: string;
  name: string;
  variant: string;
  sku: string;
  qty: number;
  unitPrice: number;
  art: ProductArt;
}

export interface ShipmentEvent {
  id: string;
  title: string;
  at?: string;
  /** Free text after the time, e.g. "label printed". */
  note?: string;
  status: "done" | "current" | "upcoming";
  /** Expected time for upcoming steps. */
  expected?: string;
}

export interface Order {
  id: string;
  tenantId: TenantId;
  number: number;
  placedAt: string;
  customer: Customer;
  lines: OrderLine[];
  deliveryFee: number;
  courier: CourierId | null;
  status: ParcelStatus | "pending" | "cancelled";
  trackingNo?: string;
  weightKg: number;
  /** City as typed by the customer, and the courier city it maps to (null = unmatched). */
  cityInput: string;
  cityMatch: string | null;
  packed: boolean;
  /** WhatsApp customer-confirmation progress (drives Confirmed / No reply stages). */
  confirmationStatus: OrderConfirmationStatus;
  /** Present when a WhatsApp confirmation thread exists for this order. */
  confirmation?: OrderConfirmationSummary;
  rider?: { name: string; phoneMasked: string };
  events: ShipmentEvent[];
  eta?: string;
  labels: OrderLabel[];
  /** Private note from the store team. */
  internalNote?: string;
}

export type LabelColor = "neutral" | "gold" | "green" | "red" | "blue" | "ink";
export const LABEL_COLORS: LabelColor[] = ["neutral", "gold", "green", "red", "blue", "ink"];

export interface OrderLabel {
  id: string;
  name: string;
  color: LabelColor;
}

export interface OrderLabelSummary extends OrderLabel {
  /** Orders carrying this label. */
  count: number;
}

/** Orders list filters; every field optional. */
export interface OrderFilter {
  view?: OrderView;
  /** Order number, customer name, phone, city or tracking number. */
  q?: string;
  courier?: CourierId;
  labelId?: string;
  range?: DateRange;
}

export type SettlementStatus = "scheduled" | "mismatch" | "paid";

export interface SettlementBatch {
  id: string;
  courier: CourierId;
  batch: string;
  expected: number;
  remitted: number;
  status: SettlementStatus;
  /** For scheduled batches, e.g. "Thu". */
  paysOn?: string;
  /** Cash the courier reports collected. */
  collected?: number;
  parcels?: number;
  weekOf?: string;
  paidAt?: string;
  /** Bank / transfer reference the merchant recorded. */
  reference?: string;
  note?: string;
}

export type SettlementView = "all" | "scheduled" | "mismatch" | "paid";

export interface SettlementFilter {
  view?: SettlementView;
  courier?: CourierId;
}

export interface SettlementDetail extends SettlementBatch {
  disputes: Dispute[];
}

export interface ShortParcel {
  orderNumber: number;
  deliveredAt: string;
  amount: number;
}

export interface Dispute {
  id?: string;
  courier: CourierId;
  batch: string;
  resolvedAt?: string;
  /** When the merchant raised it with the courier. */
  openedAt?: string;
  parcels: ShortParcel[];
}

export interface CodSummary {
  weekOf: string;
  expected: number;
  parcels: number;
  remitted: number;
  heldByCouriers: number;
  withCustomers: number;
  short: number;
  courierCount: number;
}

/** What the admin may see about a courier account. Raw keys never leave the server. */
export interface CourierAccountView {
  courier: CourierId;
  connected: boolean;
  lastSyncedAt?: string;
  keyLabel: string;
  /** e.g. "••••••••••••a91f" — built server-side from the last 4 chars. */
  maskedKey?: string;
  secondField: { label: string; value?: string; placeholder: string; mono: boolean };
  autoBook: boolean;
}

export interface CityMapping {
  id: string;
  input: string;
  mappedTo: string | null;
  auto: boolean;
}

export interface DomainView {
  host: string;
  kind: "platform" | "custom";
  status: "live" | "pending_dns";
  record?: { type: "CNAME"; name: string; value: string };
  checkedAt?: string;
  /** Platform address only: the last setup note (an error, or what it is waiting for). */
  setupError?: string;
  /** True when the note means "waiting for Vercel's DNS check", not a failure. */
  setupWaiting?: boolean;
}

export interface ScanEvent {
  id: string;
  at: string;
  orderNumber: number;
  result: "verified" | "wrong_courier" | "returned";
  courier: CourierId;
  expectedCourier?: CourierId;
}

export interface Handover {
  courier: CourierId;
  scanned: number;
  total: number;
  handedOver: number;
  wrongCourierCaught: number;
  codReversed: number;
  lastVerified?: { orderNumber: number; customer: string; city: string; cod: number };
}

export interface DashboardSummary {
  codWaiting: number;
  codParcels: number;
  codCouriers: number;
  codTrend: number[];
  ordersToday: number;
  ordersTrendPct: number;
  /** Pending and not packed. */
  toConfirm: number;
  outForDelivery: number;
  arrivingTonight: number;
  returnsToReview: number;
  returnsNeedCall: number;
  pipeline: Record<ParcelStatus, number>;
  syncedAt: string;
  readyToShip: number;
  attention: Array<{ id: string; tone: "red" | "gold" | "mute"; text: string; href: string }>;
}

export interface OnboardingState {
  products: number;
  themeName: string;
  themeEdits: number;
  connectedCouriers: CourierId[];
  domainConnected: boolean;
  testOrderPlaced: boolean;
}

export interface CustomerSummary {
  phone: string;
  name: string;
  city: string;
  orders: number;
  delivered: number;
  returned: number;
  failed: number;
  /** Paisa across non-cancelled orders. */
  spent: number;
  lastOrderAt: string;
  lastOrderNumber: number;
  firstOrderAt?: string;
  risk: "low" | "watch" | "high";
  blocked?: boolean;
}

export type CustomerView = "all" | "low" | "watch" | "high" | "blocked";
export type CustomerSort = "recent" | "orders" | "spent" | "name";

export interface CustomerFilter {
  view?: CustomerView;
  q?: string;
  sort?: CustomerSort;
}

export interface CustomerDetail extends CustomerSummary {
  note?: string;
  blockReason?: string;
  blockedBy?: string;
  blockedAt?: string;
  /** Delivery addresses used, newest first. */
  addresses: Array<{ address: string; city: string; lastUsed: string }>;
}

export interface StorePageSummary {
  id: string;
  slug: string;
  title: string;
  /** "template": the product or collection page template. */
  kind: "home" | "content" | "template";
  visible: boolean;
  menu: "none" | "header" | "footer";
  savedAt: string;
  /** Draft differs from what shoppers see. */
  unpublished: boolean;
}

export interface ContentPage {
  id: string;
  slug: string;
  title: string;
  body: string;
  visible: boolean;
  menu: "none" | "header" | "footer";
  seoDescription: string;
  /** Built with more than one text section in the editor: the form leaves its sections alone. */
  customized: boolean;
}

export interface CartLine {
  productId: string;
  name: string;
  variant: string;
  qty: number;
  unitPrice: number;
  art: ProductArt;
}

export interface Cart {
  lines: CartLine[];
  deliveryFee: number;
  freeDeliveryOver: number;
}
