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

/** Match what a customer typed to a courier city: exact or known alias. */
const CITY_ALIASES: Record<string, string> = {
  lahor: "Lahore",
  pindi: "Rawalpindi",
  isb: "Islamabad",
  khi: "Karachi",
  fsd: "Faisalabad",
};

export function matchCity(input: string): string | null {
  const q = input.trim().toLowerCase();
  if (!q) return null;
  const exact = COURIER_CITIES.find((c) => c.toLowerCase() === q);
  if (exact) return exact;
  return CITY_ALIASES[q] ?? null;
}

/** First courier city whose name starts with the typed prefix (min 3 chars). */
export function suggestCity(input: string): string | null {
  const head = input.trim().toLowerCase().slice(0, 3);
  if (head.length < 3) return null;
  return COURIER_CITIES.find((c) => c.toLowerCase().startsWith(head)) ?? null;
}
