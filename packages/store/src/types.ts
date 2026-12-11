import type { CourierId } from "@crackastore/couriers";
import type {
  ConfirmationLanguage,
  OrderConfirmationEventType,
  OrderConfirmationStatus,
  ParcelStatus,
} from "@crackastore/db";

/** All money fields are integer paisa. All timestamps are ISO-8601 strings. */

export type ProductArt = { base: string; stripe: string };

export type LabelColor = "neutral" | "gold" | "green" | "red" | "blue" | "ink";

export interface OrderLabel {
  id: string;
  name: string;
  color: LabelColor;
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
  note?: string;
  status: "done" | "current" | "upcoming";
  expected?: string;
}

export interface OrderCustomer {
  name: string;
  phone: string;
  city: string;
  address: string;
  history: { delivered: number; returned: number; refused: number };
}

export interface Order {
  id: string;
  tenantId: string;
  number: number;
  placedAt: string;
  customer: OrderCustomer;
  lines: OrderLine[];
  deliveryFee: number;
  courier: CourierId | null;
  status: ParcelStatus | "pending" | "cancelled";
  trackingNo?: string;
  weightKg: number;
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
  internalNote?: string;
}

export interface OrderConfirmationEventSummary {
  id: string;
  type: OrderConfirmationEventType;
  intent?: string;
  note?: string;
  createdAt: string;
}

export interface OrderConfirmationSummary {
  id: string;
  status: OrderConfirmationStatus;
  needsAttention: boolean;
  escalationReason?: string;
  lastCustomerLanguage?: ConfirmationLanguage | null;
  remindAt?: string;
  noReplyAt?: string;
  firstMessageSentAt?: string;
  reminderSentAt?: string;
  /** Loaded on order detail; omitted on list rows. */
  events?: OrderConfirmationEventSummary[];
}

/**
 * Where an order is in its life, as the merchant sees it. While the parcel is
 * still pending and unpacked, confirmationStatus splits To confirm / Confirmed /
 * No reply; packed means ready to ship.
 */
export type OrderStage =
  | "to_confirm"
  | "confirmed"
  | "no_reply"
  | "packed"
  | "booked"
  | "picked_up"
  | "in_transit"
  | "out_for_delivery"
  | "attempt_failed"
  | "delivered"
  | "returned"
  | "cancelled";

/** Tabs on the orders list. */
export type OrderView =
  | "all"
  | "to_confirm"
  | "confirmed"
  | "no_reply"
  | "ready"
  | "shipping"
  | "problems"
  | "delivered"
  | "returned"
  | "cancelled";

export type DateRange = "today" | "7d" | "30d" | "all";

export interface OrderFilter {
  view?: OrderView;
  /** Order number, customer name, phone, city or tracking number. */
  q?: string;
  courier?: CourierId;
  labelId?: string;
  range?: DateRange;
  /** Single merchant stage (agent-friendly; overrides view when set). */
  status?: OrderStage;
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
  openedAt?: string;
  parcels: ShortParcel[];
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
  pipeline: Partial<Record<ParcelStatus, number>> & {
    booked: number;
    picked_up: number;
    in_transit: number;
    out_for_delivery: number;
    delivered: number;
    attempt_failed: number;
    returned: number;
  };
  syncedAt: string;
  readyToShip: number;
  attention: Array<{ id: string; tone: "red" | "gold" | "mute"; text: string; href: string }>;
}

export type CustomerRisk = "low" | "watch" | "high";

export interface CustomerSummary {
  phone: string;
  name: string;
  city: string;
  orders: number;
  delivered: number;
  returned: number;
  failed: number;
  spent: number;
  lastOrderAt: string;
  lastOrderNumber: number;
  firstOrderAt?: string;
  risk: CustomerRisk;
  blocked?: boolean;
}

export interface CustomerDetail extends CustomerSummary {
  note?: string;
  blockReason?: string;
  blockedBy?: string;
  blockedAt?: string;
  addresses: Array<{ address: string; city: string; lastUsed: string }>;
}

export type StockState = "out" | "low" | "ok";

export interface StockProduct {
  id: string;
  name: string;
  sku: string;
  stock: number;
  lowStockAt: number;
  status: "draft" | "active";
  state: StockState;
}

export interface BookResult {
  booked: Array<{ number: number; courier: CourierId; trackingNo: string }>;
  failed: Array<{ number: number; error: string }>;
}

export interface PackResult {
  packed: boolean;
  /** True when the order's courier has auto-book enabled (caller may book next). */
  autoBook: boolean;
}

export interface DashboardPlanContext {
  planName: string;
  ordersUsed: number;
  ordersPerMonth: number;
}
