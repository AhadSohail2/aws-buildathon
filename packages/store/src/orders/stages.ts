import type { Order } from "../types";
import type { OrderStage } from "../types";

/** Which stages each orders-list tab shows. */
export const VIEW_STAGES: Record<
  Exclude<import("../types").OrderView, "all">,
  OrderStage[]
> = {
  to_confirm: ["to_confirm"],
  ready: ["packed"],
  shipping: ["booked", "picked_up", "in_transit", "out_for_delivery"],
  problems: ["attempt_failed"],
  delivered: ["delivered"],
  returned: ["returned"],
  cancelled: ["cancelled"],
};

/**
 * Allowed moves. Before booking the store drives the order; after booking the
 * courier sync normally does, and these are manual corrections.
 */
export const NEXT_STAGES: Record<OrderStage, OrderStage[]> = {
  to_confirm: ["packed", "cancelled"],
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

/** Merchant status moves the WhatsApp admin agent may propose (not courier corrections). */
export const AGENT_STATUS_TARGETS = ["packed", "booked", "to_confirm"] as const;
export type AgentStatusTarget = (typeof AGENT_STATUS_TARGETS)[number];

export function stageOf(o: Pick<Order, "status" | "packed">): OrderStage {
  if (o.status === "pending") return o.packed ? "packed" : "to_confirm";
  return o.status;
}

export function canMove(from: OrderStage, to: OrderStage): boolean {
  return NEXT_STAGES[from].includes(to);
}
