import { matchConfirmationPhrase } from "../order-confirmation/phrases";

/** Confirm phrases while awaiting order confirmation — includes bare "ok". */
const ORDER_CONFIRM = new Set([
  "ok",
  "okay",
  "okey",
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
  "theek",
  "theek hai",
  "sahi",
  "sahi hai",
  "bilkul",
  "ji haan",
  "jee haan",
  "haan ji",
  "han ji",
  "ہاں",
  "جی",
  "ٹھیک",
  "ٹھیک ہے",
  "صحیح",
]);

const ORDER_CANCEL = new Set([
  "cancel",
  "cancelled",
  "canceled",
  "stop",
  "nahi chahiye",
  "nahin chahiye",
  "rehny do",
  "rehnay do",
  "rehne do",
  "mat bhejo",
  "order cancel",
  "cancel order",
  "بند",
  "منسوخ",
  "کینسل",
  "نہیں چاہیے",
]);

const MORE_YES = new Set([
  "yes",
  "y",
  "haan",
  "han",
  "ji",
  "jee",
  "aur",
  "haan aur",
  "ji aur",
  "yes please",
  "ہاں",
  "جی",
  "اور",
]);

const MORE_NO = new Set([
  "no",
  "n",
  "nahi",
  "nahin",
  "bas",
  "bass",
  "bas itna",
  "no thanks",
  "nahi bas",
  "نہیں",
  "بس",
]);

function normalize(message: string): string {
  return message
    .trim()
    .toLowerCase()
    .replace(/[.!?؟،,]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function matchOrderConfirm(message: string): boolean {
  const n = normalize(message);
  if (!n) return false;
  if (ORDER_CONFIRM.has(n)) return true;
  return matchConfirmationPhrase(message) === "confirm";
}

const SOFT_NO = new Set(["no", "n", "nahi", "nahin", "nae", "nai", "نہیں", "نهیں", "نا"]);

export function matchOrderCancel(message: string): boolean {
  const n = normalize(message);
  if (!n) return false;
  if (ORDER_CANCEL.has(n)) return true;
  // Bare "nahi" / "no" means "no more items" or reuse-reject — not a full cancel.
  if (SOFT_NO.has(n)) return false;
  return matchConfirmationPhrase(message) === "cancel";
}

export function matchMoreItemsYes(message: string): boolean {
  return MORE_YES.has(normalize(message));
}

export function matchMoreItemsNo(message: string): boolean {
  return MORE_NO.has(normalize(message));
}

export function matchReuseYes(message: string): boolean {
  return matchOrderConfirm(message) || matchMoreItemsYes(message);
}

export function matchReuseNo(message: string): boolean {
  return matchMoreItemsNo(message) || normalize(message) === "no";
}
