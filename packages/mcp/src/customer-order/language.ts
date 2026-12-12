import { detectCustomerLanguage } from "../order-confirmation/language";
import type { CustomerLanguage } from "./types";

const SHORT_ACK =
  /^(yes|y|yep|yeah|ok|okay|haan|han|haa|ha|ji|jee|theek|sahi|no|n|nahi|nahin|nae|nai)$/i;

function hasUrduScript(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

/**
 * Sticky language for the order flow.
 * Default is English. Switch only when the customer clearly uses Roman Urdu or Urdu script.
 */
export function resolveOrderLanguage(
  text: string,
  previous?: CustomerLanguage | null,
): CustomerLanguage {
  const value = text.trim();
  if (!value) return previous ?? "en";

  if (hasUrduScript(value)) return "ur";

  if (previous && SHORT_ACK.test(value.replace(/[.!?؟،,]+$/g, "").trim())) {
    return previous;
  }

  const detected = detectCustomerLanguage(value);
  if (!previous) {
    // First message: stay English unless the customer wrote Roman Urdu / Urdu.
    if (detected === "roman_ur") return "roman_ur";
    if (detected === "ur") return "ur";
    return "en";
  }
  return detected;
}
