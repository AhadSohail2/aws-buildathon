export type PhraseIntent = "confirm" | "cancel";

/** Full-message confirm phrases (Latin + Urdu script). Bare "ok" is intentionally absent. */
const CONFIRM_PHRASES = new Set([
  "yes",
  "y",
  "yep",
  "yeah",
  "confirm",
  "confirmed",
  "haan",
  "han",
  "haa",
  "ha",
  "ji",
  "jee",
  "jee haan",
  "ji haan",
  "haan ji",
  "han ji",
  "bilkul",
  "theek",
  "theek hai",
  "sahi",
  "sahi hai",
  "ok confirm",
  "yes confirm",
  "haan confirm",
  "confirm karo",
  "confirm kardo",
  "ہاں",
  "هاں",
  "جی",
  "جی ہاں",
  "ہاں جی",
  "بالکل",
  "ٹھیک",
  "ٹھیک ہے",
  "صحیح",
  "تصدیق",
]);

const CANCEL_PHRASES = new Set([
  "no",
  "n",
  "cancel",
  "cancelled",
  "canceled",
  "nahi",
  "nahin",
  "nae",
  "nai",
  "mat bhejo",
  "mat bhejna",
  "cancel karo",
  "cancel kardo",
  "order cancel",
  "cancel order",
  "نہیں",
  "نهیں",
  "نا",
  "منسوخ",
  "کینسل",
  "آرڈر منسوخ",
]);

function normalizePhrase(message: string): string {
  return message
    .trim()
    .toLowerCase()
    .replace(/[.!?؟،,]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Exact / near-exact confirm or cancel. Longer sentences return null so the
 * model can classify them.
 */
export function matchConfirmationPhrase(message: string): PhraseIntent | null {
  const normalized = normalizePhrase(message);
  if (!normalized) return null;
  if (CONFIRM_PHRASES.has(normalized)) return "confirm";
  if (CANCEL_PHRASES.has(normalized)) return "cancel";
  return null;
}
