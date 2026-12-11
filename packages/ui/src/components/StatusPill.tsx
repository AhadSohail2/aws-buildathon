import { Pill, type PillTone } from "./Pill";

export type ParcelStatus =
  | "booked"
  | "picked_up"
  | "in_transit"
  | "out_for_delivery"
  | "delivered"
  | "attempt_failed"
  | "returned";

export type ProductStatus = "draft" | "active";

/** Before a courier is involved. */
export type OrderStatus = "pending" | "cancelled";

export type Status = ParcelStatus | ProductStatus | OrderStatus;

export const STATUS_META: Record<Status, { label: string; tone: PillTone }> = {
  booked: { label: "Booked", tone: "neutral" },
  picked_up: { label: "Picked up", tone: "blue" },
  in_transit: { label: "In transit", tone: "blue" },
  out_for_delivery: { label: "Out for delivery", tone: "blue" },
  delivered: { label: "Delivered", tone: "green" },
  attempt_failed: { label: "Attempt failed", tone: "red" },
  returned: { label: "Returned", tone: "red" },
  pending: { label: "To confirm", tone: "gold" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  draft: { label: "Draft", tone: "neutral" },
  active: { label: "Active", tone: "green" },
};

export function StatusPill({ status, className }: { status: Status; className?: string }) {
  const meta = STATUS_META[status];
  return (
    <Pill tone={meta.tone} className={className}>
      {meta.label}
    </Pill>
  );
}
