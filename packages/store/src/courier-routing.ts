import type { CourierId } from "@crackastore/couriers";

/** City names couriers accept (shared list until per-courier lists are synced). */
export const COURIER_CITIES = [
  "Lahore", "Karachi", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar", "Quetta",
  "Sialkot", "Gujranwala", "Hyderabad", "Sheikhupura", "Bahawalpur", "Sargodha", "Abbottabad", "Sukkur",
] as const;

/** Platform default auto-pick: courier with the best coverage/rate per city. */
export const AUTO_COURIER_BY_CITY: Record<string, CourierId> = {
  Lahore: "postex", Karachi: "tcs", Rawalpindi: "leopards", Islamabad: "leopards", Multan: "postex",
  Sialkot: "postex", Quetta: "tcs", Hyderabad: "leopards", Gujranwala: "postex", Peshawar: "tcs",
  Faisalabad: "postex", Sheikhupura: "postex", Bahawalpur: "leopards", Sargodha: "postex",
  Abbottabad: "leopards", Sukkur: "tcs",
};
