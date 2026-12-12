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
 * Prefer polite English so the default tone stays clear.
 */
export function fallbackReply(_text?: string): string {
  return [
    "I cannot currently help with that.",
    "If you need help with anything else, just tell me.",
    "Or if you would like to speak with the owner, reply and we will escalate.",
  ].join(" ");
}
