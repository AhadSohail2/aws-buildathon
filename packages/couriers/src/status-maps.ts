import type { CourierId, ShipmentStatus } from "./types";

/**
 * Each courier reports progress in its own words. These tables map the raw
 * status text (case-insensitive, punctuation ignored) to our seven states.
 * Unknown text falls back to keyword rules, then to "in_transit".
 */
const MAPS: Record<CourierId, Record<string, ShipmentStatus>> = {
  postex: {
    "unbooked": "booked",
    "booked": "booked",
    "postex warehouse": "picked_up",
    "picked by postex": "picked_up",
    "en route to destination": "in_transit",
    "arrived at destination city": "in_transit",
    "out for delivery": "out_for_delivery",
    "delivered": "delivered",
    "delivery under review": "attempt_failed",
    "attempted": "attempt_failed",
    "returned": "returned",
    "return in transit": "returned",
  },
  tcs: {
    "booked": "booked",
    "shipment picked": "picked_up",
    "arrived at tcs facility": "in_transit",
    "departed from tcs facility": "in_transit",
    "arrived at destination": "in_transit",
    "out for delivery": "out_for_delivery",
    "delivered": "delivered",
    "consignee not available": "attempt_failed",
    "refused to accept": "attempt_failed",
    "returned to shipper": "returned",
  },
  leopards: {
    "pickup request sent": "booked",
    "consignment booked": "booked",
    "picked by courier": "picked_up",
    "dispatched": "in_transit",
    "arrived at station": "in_transit",
    "assign to courier": "out_for_delivery",
    "delivered": "delivered",
    "pending": "attempt_failed",
    "being return": "returned",
    "returned to shipper": "returned",
  },
  trax: {
    "shipment created": "booked",
    "shipment picked": "picked_up",
    "in transit": "in_transit",
    "at destination hub": "in_transit",
    "out for delivery": "out_for_delivery",
    "delivered": "delivered",
    "delivery attempted": "attempt_failed",
    "return to origin": "returned",
    "returned": "returned",
  },
};

const KEYWORDS: Array<[RegExp, ShipmentStatus]> = [
  [/\breturn/, "returned"],
  [/\b(refus|attempt|not available|unreachable|failed)/, "attempt_failed"],
  [/\bout for delivery|\bassign(ed)? to (rider|courier)/, "out_for_delivery"],
  [/\bdelivered\b/, "delivered"],
  [/\bpick(ed)?\b/, "picked_up"],
  [/\bbook/, "booked"],
];

const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

export function mapStatus(courier: CourierId, raw: string): ShipmentStatus {
  const key = clean(raw);
  const exact = MAPS[courier][key];
  if (exact) return exact;
  for (const [re, status] of KEYWORDS) if (re.test(key)) return status;
  return "in_transit";
}
