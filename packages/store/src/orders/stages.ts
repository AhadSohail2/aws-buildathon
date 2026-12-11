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

export function stageOf(o: Pick<Order, "status" | "packed">): OrderStage {
  if (o.status === "pending") return o.packed ? "packed" : "to_confirm";
  return o.status;
}
