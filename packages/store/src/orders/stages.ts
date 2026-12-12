import type { Order, OrderStage } from "../types";

/** Which stages each orders-list tab shows. */
export const VIEW_STAGES: Record<
  Exclude<import("../types").OrderView, "all">,
  OrderStage[]
> = {
  to_confirm: ["to_confirm"],
  confirmed: ["confirmed"],
  no_reply: ["no_reply"],
  ready: ["packed"],
  shipping: ["booked", "picked_up", "in_transit", "out_for_delivery"],
  problems: ["attempt_failed"],
  delivered: ["delivered"],
  returned: ["returned"],
  cancelled: ["cancelled"],
};

/**
 * Allowed moves. Before booking the store drives the order.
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

/** Merchant status moves the WhatsApp admin agent may propose. */
export const AGENT_STATUS_TARGETS = ["packed", "booked", "to_confirm"] as const;
export type AgentStatusTarget = (typeof AGENT_STATUS_TARGETS)[number];

export type StageInput = Pick<Order, "status" | "packed" | "confirmationStatus">;

/**
 * Merchant-facing stage. Customer confirmation only matters while the parcel
 * is still pending and not packed.
 */
export function stageOf(o: StageInput): OrderStage {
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
