import type { PillTone } from "@crackastore/ui";
import type { Order } from "../data/types";

/**
 * Where an order is in its life, as the merchant sees it. While pending and
 * unpacked, confirmationStatus splits To confirm / Confirmed / No reply.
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

export type ParcelStage = Exclude<
  OrderStage,
  "to_confirm" | "confirmed" | "no_reply" | "packed" | "cancelled"
>;

export const STAGE_META: Record<OrderStage, { label: string; tone: PillTone; /** Wording in the "Change status" menu. */ action: string }> = {
  to_confirm: { label: "To confirm", tone: "gold", action: "Back to “To confirm”" },
  confirmed: { label: "Confirmed", tone: "green", action: "Mark customer confirmed" },
  no_reply: { label: "No reply", tone: "red", action: "Mark no reply" },
  packed: { label: "Packed · ready to ship", tone: "blue", action: "Confirm & mark packed" },
  booked: { label: "Booked", tone: "neutral", action: "Book with courier" },
  picked_up: { label: "Picked up", tone: "blue", action: "Mark picked up" },
  in_transit: { label: "In transit", tone: "blue", action: "Mark in transit" },
  out_for_delivery: { label: "Out for delivery", tone: "blue", action: "Mark out for delivery" },
  attempt_failed: { label: "Attempt failed", tone: "red", action: "Mark delivery attempt failed" },
  delivered: { label: "Delivered", tone: "green", action: "Mark delivered" },
  returned: { label: "Returned", tone: "red", action: "Mark returned to you" },
  cancelled: { label: "Cancelled", tone: "neutral", action: "Cancel order" },
};

/**
 * Allowed moves. Before booking the store drives the order; after booking the
 * courier sync normally does, and these are manual corrections. Delivered can
 * still become returned (refused later, exchange); returned and cancelled are final.
 */
export const NEXT_STAGES: Record<OrderStage, OrderStage[]> = {
  to_confirm: ["confirmed", "no_reply", "packed", "cancelled"],
  confirmed: ["packed", "to_confirm", "cancelled"],
  no_reply: ["confirmed", "packed", "to_confirm", "cancelled"],
  packed: ["booked", "to_confirm", "cancelled"],
  booked: ["picked_up", "in_transit", "out_for_delivery", "delivered", "attempt_failed", "returned", "cancelled"],
  picked_up: ["in_transit", "out_for_delivery", "delivered", "attempt_failed", "returned"],
  in_transit: ["out_for_delivery", "delivered", "attempt_failed", "returned"],
  out_for_delivery: ["delivered", "attempt_failed", "returned"],
  attempt_failed: ["out_for_delivery", "delivered", "returned"],
  delivered: ["returned"],
  returned: [],
  cancelled: [],
};

export const ORDER_STAGES = Object.keys(STAGE_META) as OrderStage[];

export const isOrderStage = (s: unknown): s is OrderStage => typeof s === "string" && s in STAGE_META;

export function stageOf(o: Pick<Order, "status" | "packed" | "confirmationStatus">): OrderStage {
  if (o.status === "pending") {
    if (o.packed) return "packed";
    if (o.confirmationStatus === "confirmed") return "confirmed";
    if (o.confirmationStatus === "no_reply") return "no_reply";
    return "to_confirm";
  }
  return o.status;
}

export function canMove(from: OrderStage, to: OrderStage): boolean {
  return NEXT_STAGES[from].includes(to);
}

/** Statuses only a courier sync or a manual correction sets (no booking/packing side effects). */
export const PARCEL_STAGES: ParcelStage[] = ["booked", "picked_up", "in_transit", "out_for_delivery", "attempt_failed", "delivered", "returned"];

/** Timeline titles for manual updates; same wording as the courier sync. */
export function parcelEventTitle(stage: Exclude<ParcelStage, "booked">, courierName: string): string {
  switch (stage) {
    case "picked_up":
      return `Picked up by ${courierName}`;
    case "in_transit":
      return "In transit";
    case "out_for_delivery":
      return "Out for delivery";
    case "attempt_failed":
      return "Delivery attempt failed";
    case "delivered":
      return "Delivered";
    case "returned":
      return "Returned to you";
  }
}

/** Steps still to come after a parcel reaches `stage` (shown greyed in the journey). */
export function upcomingAfter(stage: ParcelStage): string[] {
  if (stage === "delivered" || stage === "returned") return [];
  if (stage === "out_for_delivery" || stage === "attempt_failed") return ["Delivered"];
  return ["Out for delivery", "Delivered"];
}

// ------------------------------------------------------------ list views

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

export const ORDER_VIEWS: Array<{ id: OrderView; label: string }> = [
  { id: "all", label: "All" },
  { id: "to_confirm", label: "To confirm" },
  { id: "confirmed", label: "Confirmed" },
  { id: "no_reply", label: "No reply" },
  { id: "ready", label: "Ready to ship" },
  { id: "shipping", label: "With courier" },
  { id: "problems", label: "Attempt failed" },
  { id: "delivered", label: "Delivered" },
  { id: "returned", label: "Returned" },
  { id: "cancelled", label: "Cancelled" },
];

export const isOrderView = (v: unknown): v is OrderView => ORDER_VIEWS.some((x) => x.id === v);

/** Which stages each tab shows. */
// The browser-safe subpath: the package root also pulls in the database client.
export { VIEW_STAGES } from "@crackastore/store/stages";

export type DateRange = "today" | "7d" | "30d" | "all";
export const DATE_RANGES: Array<{ id: DateRange; label: string }> = [
  { id: "all", label: "Any time" },
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
];
export const isDateRange = (v: unknown): v is DateRange => DATE_RANGES.some((x) => x.id === v);
