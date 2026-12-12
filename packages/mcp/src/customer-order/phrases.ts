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

/**
 * Customer asking where their order is / for tracking or status.
 * Keep this separate from product browse and social fillers.
 */
export function isTrackStatusMessage(message: string): boolean {
  const value = normalize(message);
  if (!value || value.length > 120) return false;

  if (
    /^(?:where(?:'s| is)? my order|track(?: my)? order|order (?:status|track(?:ing)?)|status of (?:my )?order|check(?: my)? order|my order status|order kahan(?: hai)?|mera order kahan(?: hai)?|order(?: ka)? status|tracking(?: number)?|parcel kahan(?: hai)?|kab (?:ayega|aayega|pahuchega|deliver)(?:\b.*)?|kab tak (?:ayega|aayega|pahuchega)|delivery kab|mera parcel kahan(?: hai)?|order track|track karo|status batao|order check)$/i.test(
      value,
    )
  ) {
    return true;
  }

  return (
    /\b(?:track(?: my)? order|order status|order kahan|parcel kahan|mera order kahan|where is my order|tracking (?:no|number|id))\b/i.test(
      value,
    ) || /\bkab (?:ayega|aayega|pahuchega)\b/i.test(value)
  );
}

/** Explicit ask to speak with the store owner / human. */
export function isTalkOwnerMessage(message: string): boolean {
  const value = normalize(message);
  if (!value || value.length > 100) return false;
  return /(?:talk(?: to)?(?: the)? owner|speak(?: to)?(?: the)? owner|call(?: the)? owner|owner se (?:baat|rabta)|owner ko (?:bulao|bolo)|insaan se baat|human please|store owner|dukandar se|malik se)/i.test(
    value,
  );
}

/**
 * Customer explicitly asking for a product photo / picture.
 * Do not treat casual product orders as photo requests.
 */
export function isShowImageMessage(message: string): boolean {
  const value = normalize(message);
  if (!value || value.length > 140) return false;

  if (
    /^(?:(?:send|show|share)(?: me)?(?: a| the)? )?(?:photo|picture|pic|image|tasveer)(?: please| pls)?$/.test(
      value,
    )
  ) {
    return true;
  }

  return (
    /\b(?:photo|picture|pic|image|images|tasveer)\b/.test(value) &&
    /(?:\b(?:send|show|share|bhej|bhejo|dikha|dikhao|dekh|dekhao)\b|\bphoto bhej|\btasveer bhej|\bpicture bhej)/.test(
      value,
    )
  );
}

/** Product name leftover after stripping photo-request wording, if any. */
export function extractShowImageProductQuery(message: string): string | null {
  const cleaned = normalize(message)
    .replace(
      /\b(?:please|pls|plz|bhejo|bhej|dikhao|dikha|dekhao|dekh|send|show|share|me|the|a|an|of|for|ka|ki|ke|mujhe|mera|meri)\b/g,
      " ",
    )
    .replace(/\b(?:photo|picture|pic|image|images|tasveer)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length >= 2 ? cleaned : null;
}
