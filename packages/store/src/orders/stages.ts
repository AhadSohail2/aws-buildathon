import type { Order } from "../types";
import type { OrderStage } from "../types";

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
