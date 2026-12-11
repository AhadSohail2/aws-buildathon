/**
 * Reads a supplier's WhatsApp reply into a quote. Rule-based (no outside
 * service): Roman Urdu, Urdu script (and Urdu digits), English and mixes.
 *
 * The output is checked against `parsedReplySchema`, the same contract an
 * AI parser would have to meet, so another parser can be swapped in behind
 * `ReplyParser` later without touching the rest of the app.
 */
import { z } from "zod";

export const parsedReplySchema = z.object({
  /** Paisa per piece. */
  unitPrice: z.number().int().positive().nullable(),
  /** Quantity the supplier mentioned (often a minimum order). */
  quantity: z.number().int().positive().nullable(),
  deliveryDays: z.number().int().min(0).max(365).nullable(),
  /** Paisa; 0 = free delivery. */
  deliveryCost: z.number().int().min(0).nullable(),
  paymentTerms: z.string().nullable(),
  isFinalOffer: z.boolean(),
  declined: z.boolean(),
  /** "Will tell you later" with no price. */
  deferred: z.boolean(),
  /** "confirm" / "ok" (used for order confirmations). */
  confirmed: z.boolean(),
  needsClarification: z.boolean(),
  /** What to ask about: the price, delivery details, or a nudge for later. */
  clarificationQuestion: z.enum(["price", "delivery", "later"]).nullable(),
  confidence: z.number().min(0).max(1),
});
export type ParsedReply = z.infer<typeof parsedReplySchema>;

export interface ParseHints {
  /** Quantity asked for, used to turn a total into a per-piece price. */
  quantity?: number;
}

export type ReplyParser = (text: string, hints?: ParseHints) => ParsedReply | Promise<ParsedReply>;

/** Replies below this confidence get one clarifying question. */
export const MIN_CONFIDENCE = 0.7;

const URDU_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** Urdu/Arabic digits → ASCII, Urdu punctuation → ASCII, lower case. */
export function normalizeText(text: string): string {
  let out = "";
  for (const ch of text) {
    const u = URDU_DIGITS.indexOf(ch);
    const a = ARABIC_DIGITS.indexOf(ch);
    if (u >= 0) out += String(u);
    else if (a >= 0) out += String(a);
    else if (ch === "،" || ch === "٫") out += ",";
    else if (ch === "۔") out += ".";
    else out += ch;
  }
  return out.toLowerCase().replace(/\s+/g, " ").trim();
}

const WORD_NUMBERS: Record<string, number> = {
  ek: 1, aik: 1, one: 1, ایک: 1,
  do: 2, two: 2, دو: 2,
  teen: 3, tin: 3, three: 3, تین: 3,
  char: 4, chaar: 4, four: 4, چار: 4,
  panch: 5, paanch: 5, five: 5, پانچ: 5,
  chhe: 6, che: 6, chay: 6, six: 6, چھ: 6,
  saat: 7, sat: 7, seven: 7, سات: 7,
  aath: 8, ath: 8, eight: 8, آٹھ: 8,
  nau: 9, nine: 9, نو: 9,
  das: 10, ten: 10, دس: 10,
};

const DAY = String.raw`(?:din|dino|dinon|days?|دن|دنوں|روز)`;
const WEEK = String.raw`(?:hafta|hafte|haftay|weeks?|ہفتہ|ہفتے)`;
const PIECES = String.raw`(?:pcs|pc|pieces?|peace|piece|suits?|suit|nag|than|پیس|عدد|سوٹ)`;
const DELIVERY = String.raw`(?:delivery|dilivery|deliverey|ڈیلیوری|ڈلیوری|shipping|kiraya|kiraaya|cargo|کرایہ)`;
const CURRENCY_BEFORE = /(?:rs\.?|pkr|rupees?)\s*$/;
const CURRENCY_AFTER = /^\s*(?:rs\b|rupees?|rupay|rupaye|روپے|روپیہ|روپیے|\/-)/;
const RATE_AFTER = /^\s*(?:\/-\s*)?(?:ka|ki|ke)?\s*(?:rate|reat|ریٹ|ka rate)/;
const RATE_BEFORE = /(?:rate|reat|ریٹ|price|qeemat|keemat|قیمت|offer)\s*(?:hai|he|:|-|is|of|ho ga|hoga|rs\.?)?\s*$/;
const PER_PIECE_AFTER = new RegExp(String.raw`^\s*(?:rs\.?|روپے)?\s*(?:\/-)?\s*(?:\/|per|fi|each|har|فی)\s*${PIECES}`);
const FINAL_AFTER = /^\s*(?:rs\.?|روپے|\/-)?\s*(?:last|final|fix|fixed|aakhri|akhri|آخری|فائنل)/;
const TOTAL_BEFORE = /(?:total|kul|sab ka|sab|کل|ٹوٹل)\s*(?:rs\.?|:|-|amount)?\s*$/;
const TOTAL_AFTER = /^\s*(?:rs\.?|روپے|\/-)?\s*(?:total|kul|کل|ٹوٹل|sab ka)/;

interface NumberToken {
  value: number;
  start: number;
  end: number;
  before: string;
  after: string;
  currency: boolean;
}

function findNumbers(t: string): NumberToken[] {
  const re = /(rs\.?\s*|pkr\s*)?(\d+(?:,\d{2,3})*(?:\.\d+)?)\s*(k\b|thousand|hazar|hazaar|ہزار|lakh|lac|لاکھ)?/g;
  const out: NumberToken[] = [];
  for (const m of t.matchAll(re)) {
    const raw = m[2].replace(/,/g, "");
    let value = Number(raw);
    const suffix = m[3];
    if (suffix) value *= /lakh|lac|لاکھ/.test(suffix) ? 100_000 : 1000;
    if (!Number.isFinite(value)) continue;
    const start = m.index;
    const end = start + m[0].length;
    out.push({
      value,
      start,
      end,
      before: t.slice(Math.max(0, start - 30), start),
      after: t.slice(end, end + 30),
      currency: Boolean(m[1]) || CURRENCY_BEFORE.test(t.slice(Math.max(0, start - 8), start)),
    });
  }
  return out;
}

function wordDays(t: string): number | null {
  const words = Object.keys(WORD_NUMBERS).join("|");
  const m = t.match(new RegExp(String.raw`(?:^|\s)(${words})\s*(${DAY.slice(3, -1)}|${WEEK.slice(3, -1)})`));
  if (m) {
    const n = WORD_NUMBERS[m[1]];
    return new RegExp(WEEK).test(m[2]) ? n * 7 : n;
  }
  const near = new RegExp(String.raw`${DELIVERY}.{0,20}(kal|tomorrow|parson|aaj|today|same day)|(kal|tomorrow|parson|aaj|today|same day).{0,20}${DELIVERY}`);
  const d = t.match(near);
  if (d) {
    const w = d[1] ?? d[2];
    if (w === "parson") return 2;
    if (w === "aaj" || w === "today" || w === "same day") return 0;
    return 1;
  }
  if (new RegExp(String.raw`(?:^|\s)${WEEK}`).test(t) && new RegExp(DELIVERY).test(t)) return 7;
  return null;
}

const FREE_DELIVERY = new RegExp(
  String.raw`${DELIVERY}\s*(?:charges?\s*)?(?:bilkul\s*)?(?:free|muft|مفت|فری|nahi lagegi|nahi lage gi|no charge)|(?:free|muft|مفت|فری)\s*${DELIVERY}`,
);
const FINAL = /\b(?:last|final|fixed|aakhri|akhri|lowest|best and final)\b|آخری|فائنل|is se kam nahi ho( ga|ga)?/;
const DECLINE =
  /stock nahi|stock khatam|stock khtm|maal nahi|mal nahi|available nahi|dastyab nahi|nahi kar sakte|nahi de sakte|nahi milega|not available|out of stock|no stock|can'?t supply|cannot supply|اسٹاک نہیں|سٹاک نہیں|مال نہیں|دستیاب نہیں|نہیں کر سکتے|معذرت/;
const DEFER =
  /bata deta|bata dunga|bata doon|bata du|bata dain ge|bata den ge|batata hun|batata hoon|baad mein|bad mein|thori der|thodi der|check kar ke|pata kar ke|kal tak|will let you know|get back|let me check|بتا دوں گا|بتاتا ہوں|بتا دیتا|بعد میں/;
const CONFIRM = /\bconfirm(ed)?\b|\bdone\b|^ok(ay)?\b|theek hai|thik hai|^(ji|jee|haan|han|g)\b|کنفرم|ٹھیک ہے|^جی|^ہاں/;
const PAYMENT =
  /(\d+\s*%\s*(?:advance|ایڈوانس)(?:[^,.]{0,25})?|full advance|advance payment|advance|cash on delivery|\bcod\b|udhaar|udhar|credit(?: of)? \d+ (?:din|days)|\d+ (?:din|days) (?:ka )?(?:credit|udhaar|udhar)|ایڈوانس|ادھار)/;

export function parseSupplierReply(text: string, hints: ParseHints = {}): ParsedReply {
  const t = normalizeText(text);
  const nums = findNumbers(t);

  let unitPrice: number | null = null; // rupees until the end
  let priceStrength = 0; // 2 = clearly a rate, 1 = a bare number
  let quantity: number | null = null;
  let deliveryDays: number | null = null;
  let deliveryCost: number | null = null;
  let total: number | null = null;
  const loose: NumberToken[] = [];

  for (const n of nums) {
    const after = n.after;
    const before = n.before;
    if (/^\s*(?:%|percent)/.test(after)) continue;
    if (new RegExp(String.raw`^\s*(?:working\s*)?${DAY}`).test(after)) {
      deliveryDays ??= n.value;
      continue;
    }
    if (new RegExp(String.raw`^\s*${WEEK}`).test(after)) {
      deliveryDays ??= n.value * 7;
      continue;
    }
    // "950/-" is how a rate is written, even when "delivery" follows.
    if (PER_PIECE_AFTER.test(after) || RATE_AFTER.test(after) || FINAL_AFTER.test(after) || /^\s*\/-/.test(after)) {
      if (unitPrice == null) {
        unitPrice = n.value;
        priceStrength = 2;
      }
      continue;
    }
    if (new RegExp(String.raw`^\s*${PIECES}`).test(after)) {
      quantity ??= n.value;
      continue;
    }
    if (TOTAL_BEFORE.test(before) || TOTAL_AFTER.test(after)) {
      total ??= n.value;
      continue;
    }
    const deliveryBefore = new RegExp(String.raw`${DELIVERY}\s*(?:charges?|charge|kharcha)?\s*(?:ke|ka|ki|:|-|hain|hai|honge)?\s*(?:rs\.?|pkr)?\s*$`);
    const deliveryAfter = new RegExp(String.raw`^\s*(?:rs\.?|روپے|rupees?|\/-)?\s*(?:${DELIVERY}|charges)`);
    if (deliveryBefore.test(before) || deliveryAfter.test(after)) {
      deliveryCost ??= n.value;
      continue;
    }
    if (n.currency || CURRENCY_AFTER.test(after) || RATE_BEFORE.test(before)) {
      if (unitPrice == null) {
        unitPrice = n.value;
        priceStrength = 2;
      }
      continue;
    }
    loose.push(n);
  }

  if (deliveryDays == null) deliveryDays = wordDays(t);
  if (FREE_DELIVERY.test(t)) deliveryCost = 0;

  const qtyForTotal = hints.quantity ?? quantity ?? null;
  // A number far above any per-piece rate is a total for the whole order.
  if (unitPrice != null && unitPrice > 100_000 && qtyForTotal) {
    total ??= unitPrice;
    unitPrice = null;
    priceStrength = 0;
  }
  if (unitPrice == null && total != null && qtyForTotal) {
    unitPrice = Math.round((total / qtyForTotal) * 100) / 100;
    priceStrength = 2;
  }
  if (unitPrice == null) {
    const candidates = loose.filter((n) => n.value >= 10 && n.value <= 100_000);
    if (candidates.length > 0) {
      unitPrice = Math.max(...candidates.map((c) => c.value));
      priceStrength = candidates.length === 1 ? 1 : 0.5;
    }
  }

  const isFinalOffer = FINAL.test(t);
  const pay = t.match(PAYMENT);
  const paymentTerms = pay ? pay[1].trim() : null;
  const declined = unitPrice == null && DECLINE.test(t);
  const deferred = unitPrice == null && !declined && DEFER.test(t);
  const confirmed = unitPrice == null && !declined && CONFIRM.test(t);

  let confidence: number;
  if (declined) confidence = 0.9;
  else if (deferred) confidence = 0.8;
  else if (unitPrice == null) confidence = confirmed ? 0.8 : 0.2;
  else {
    confidence = priceStrength >= 2 ? 0.8 : priceStrength === 1 ? 0.6 : 0.45;
    if (deliveryDays != null || deliveryCost != null) confidence += 0.1;
    if (deliveryDays != null && deliveryCost != null) confidence += 0.05;
  }
  confidence = Math.min(0.95, Math.round(confidence * 100) / 100);

  let clarificationQuestion: ParsedReply["clarificationQuestion"] = null;
  if (declined) clarificationQuestion = null;
  else if (deferred) clarificationQuestion = "later";
  else if (unitPrice == null || confidence < MIN_CONFIDENCE) clarificationQuestion = "price";
  else if (deliveryDays == null || deliveryCost == null) clarificationQuestion = "delivery";

  return parsedReplySchema.parse({
    unitPrice: unitPrice != null ? Math.round(unitPrice * 100) : null,
    quantity,
    deliveryDays,
    deliveryCost: deliveryCost != null ? Math.round(deliveryCost * 100) : null,
    paymentTerms,
    isFinalOffer: isFinalOffer && unitPrice != null,
    declined,
    deferred,
    confirmed,
    needsClarification: clarificationQuestion != null,
    clarificationQuestion,
    confidence,
  });
}

export const defaultParser: ReplyParser = parseSupplierReply;
