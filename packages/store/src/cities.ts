/** Canonical city names used at checkout and for matching typed addresses. */
export const CITIES = [
  "Lahore", "Karachi", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar", "Quetta",
  "Sialkot", "Gujranwala", "Hyderabad", "Sheikhupura", "Bahawalpur", "Sargodha", "Abbottabad", "Sukkur",
] as const;

const CITY_ALIASES: Record<string, string> = {
  lahor: "Lahore",
  pindi: "Rawalpindi",
  isb: "Islamabad",
  khi: "Karachi",
  fsd: "Faisalabad",
};

/** Match what a customer typed to a city: exact or known alias. */
export function matchCity(input: string): string | null {
  const q = input.trim().toLowerCase();
  if (!q) return null;
  const exact = CITIES.find((c) => c.toLowerCase() === q);
  if (exact) return exact;
  return CITY_ALIASES[q] ?? null;
}

/** First city whose name starts with the typed prefix (min 3 chars). */
export function suggestCity(input: string): string | null {
  const head = input.trim().toLowerCase().slice(0, 3);
  if (head.length < 3) return null;
  return CITIES.find((c) => c.toLowerCase().startsWith(head)) ?? null;
}
