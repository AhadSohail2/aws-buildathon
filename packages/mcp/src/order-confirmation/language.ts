import type { ConfirmationLanguage } from "@crackastore/db";

export type CustomerLanguage = ConfirmationLanguage;

const URDU_SCRIPT = /[\u0600-\u06FF]/;

/**
 * Roman Urdu cues — prefer roman_ur when these appear.
 * Avoid plain English commerce words (order, cancel, confirm, address, cash)
 * so English messages are not misclassified.
 */
const ROMAN_URDU =
  /\b(kya|kia|hai|hain|karo|karna|kardo|krdo|mujhe|bhej|bhejo|kitne|kitna|haan|han|nahi|nahin|shukriya|maaf|theek|thori|dobara|batao|dikhao|meri|mera|dukaan|kul|paisay|barah|intezar|taiyaari|taiyari|rabta)\b/i;

/**
 * Language of the customer's latest message.
 * Urdu script → ur, Roman Urdu keywords → roman_ur, otherwise English.
 */
export function detectCustomerLanguage(text: string): CustomerLanguage {
  const value = text.trim();
  if (!value) return "en";
  if (URDU_SCRIPT.test(value)) return "ur";
  if (ROMAN_URDU.test(value)) return "roman_ur";
  return "en";
}

/** Prefer an explicit prior language when the new message is empty or ambiguous. */
export function resolveReplyLanguage(
  text: string,
  previous?: CustomerLanguage | null,
): CustomerLanguage {
  const detected = detectCustomerLanguage(text);
  if (!text.trim() && previous) return previous;
  // Short English confirm/cancel after a Roman Urdu thread stays on prior language
  // only when the new message has no language signal — detectCustomerLanguage
  // already returns en for "yes"; keep that so English replies get English.
  return detected;
}
