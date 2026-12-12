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

/** Match what a customer typed to a city: exact, alias, or close spelling. */
export function matchCity(input: string): string | null {
  const q = input.trim().toLowerCase().replace(/\s+/g, " ");
  if (!q) return null;
  const exact = CITIES.find((c) => c.toLowerCase() === q);
  if (exact) return exact;
  if (CITY_ALIASES[q]) return CITY_ALIASES[q]!;
  // "lahore " / "Lahore." already covered; allow prefix when unique enough.
  if (q.length >= 4) {
    const prefixed = CITIES.filter((c) => c.toLowerCase().startsWith(q));
    if (prefixed.length === 1) return prefixed[0]!;
  }
  return null;
}

/** First city whose name starts with the typed prefix (min 3 chars). */
export function suggestCity(input: string): string | null {
  const head = input.trim().toLowerCase().replace(/\s+/g, " ");
  if (head.length < 3) return null;
  return (
    CITIES.find((c) => c.toLowerCase().startsWith(head.slice(0, 3))) ??
    CITIES.find((c) => c.toLowerCase().includes(head)) ??
    null
  );
}
