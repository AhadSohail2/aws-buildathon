import { AUTO_COURIER_BY_CITY, COURIER_CITIES } from "@crackastore/store";
import type { CourierId } from "@crackastore/ui";

export { AUTO_COURIER_BY_CITY, COURIER_CITIES };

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
