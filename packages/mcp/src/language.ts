const URDU_SCRIPT = /[\u0600-\u06FF]/;
const ROMAN_URDU =
  /\b(kya|kia|hai|hain|karo|karna|kardo|krdo|mujhe|bhej|bhejo|kitne|kitna|haan|han|nahi|nahin|shukriya|maaf|theek|thori|dobara|batao|dikhao|meri|mera|dukaan|likho|chahiye)\b/i;

/** Language of the merchant's latest message. English is the default. */
export function replyLanguage(text: string): "en" | "ur" {
  const value = text.trim();
  if (!value) return "en";
  if (URDU_SCRIPT.test(value)) return "ur";
  if (ROMAN_URDU.test(value)) return "ur";
  return "en";
}

/** Shown when the model call fails, in the language of the inbound message. */
export function fallbackReply(text: string): string {
  if (replyLanguage(text) === "ur") {
    return "Maaf kijiye, abhi yeh mukammal nahi ho saka. Thori der baad dobara likh dein.";
  }
  return "Sorry, I could not complete that just now. Please try again in a moment.";
}
