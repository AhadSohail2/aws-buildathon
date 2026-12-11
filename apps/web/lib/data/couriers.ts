import type { CourierId } from "@crackastore/ui";

export { AUTO_COURIER_BY_CITY, COURIER_CITIES, matchCity, suggestCity } from "@crackastore/store";

export const COURIER_FIELD_LABELS: Record<CourierId, { key: string; second: string; placeholder: string }> = {
  postex: { key: "API token (key)", second: "Pickup address", placeholder: "Warehouse address" },
  tcs: { key: "API key", second: "Account number", placeholder: "e.g. KHI-123456" },
  leopards: { key: "API key", second: "Account number", placeholder: "e.g. LHE-123456" },
  trax: { key: "API key", second: "Account number", placeholder: "e.g. TRX-123456" },
};
