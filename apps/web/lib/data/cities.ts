import { CITIES } from "@crackastore/store";

export { CITIES };

/** Match what a customer typed to a city: exact, known alias, or prefix. */
const ALIASES: Record<string, string> = { lahor: "Lahore", pindi: "Rawalpindi", isb: "Islamabad", khi: "Karachi", fsd: "Faisalabad" };

export function matchCity(input: string): string | null {
  const q = input.trim().toLowerCase();
  if (!q) return null;
  const exact = CITIES.find((c) => c.toLowerCase() === q);
  if (exact) return exact;
  return ALIASES[q] ?? null;
}

export function suggestCity(input: string): string | null {
  const head = input.trim().toLowerCase().slice(0, 3);
  if (head.length < 3) return null;
  return CITIES.find((c) => c.toLowerCase().startsWith(head)) ?? null;
}
