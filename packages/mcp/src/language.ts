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

/**
 * Shown when the model call fails or the assistant cannot help.
 * Professional English by default.
 */
export function fallbackReply(_text?: string): string {
  return [
    "I cannot help with that right now.",
    "Tell me another store task, or ask to speak with the owner.",
  ].join(" ");
}
