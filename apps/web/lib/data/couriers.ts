import type { CourierId } from "@crackastore/ui";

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

export const COURIER_FIELD_LABELS: Record<CourierId, { key: string; second: string; placeholder: string }> = {
  postex: { key: "API token (key)", second: "Pickup address", placeholder: "Warehouse address" },
  tcs: { key: "API key", second: "Account number", placeholder: "e.g. KHI-123456" },
  leopards: { key: "API key", second: "Account number", placeholder: "e.g. LHE-123456" },
  trax: { key: "API key", second: "Account number", placeholder: "e.g. TRX-123456" },
};

/** Match what a customer typed to a courier city: exact, known alias, or prefix. */
const ALIASES: Record<string, string> = { lahor: "Lahore", pindi: "Rawalpindi", isb: "Islamabad", khi: "Karachi", fsd: "Faisalabad" };

export function matchCity(input: string): string | null {
  const q = input.trim().toLowerCase();
  if (!q) return null;
  const exact = COURIER_CITIES.find((c) => c.toLowerCase() === q);
  if (exact) return exact;
  return ALIASES[q] ?? null;
}

export function suggestCity(input: string): string | null {
  const head = input.trim().toLowerCase().slice(0, 3);
  if (head.length < 3) return null;
  return COURIER_CITIES.find((c) => c.toLowerCase().startsWith(head)) ?? null;
}
