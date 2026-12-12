import { detectCustomerLanguage } from "../order-confirmation/language";
import type { CustomerLanguage } from "./types";

const SHORT_ACK =
  /^(yes|y|yep|yeah|ok|okay|haan|han|haa|ha|ji|jee|theek|sahi|no|n|nahi|nahin|nae|nai)$/i;

const CLEAR_ENGLISH =
  /\b(please|want|need|hello|hi|thanks|thank|what|how|delivery|available|price|address|name|city|cancel|confirm)\b/i;

function hasUrduScript(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

/**
 * Sticky language for the order flow.
 * Short yes/no replies keep the draft language; first ambiguous message → roman_ur.
 */
export function resolveOrderLanguage(
  text: string,
  previous?: CustomerLanguage | null,
): CustomerLanguage {
  const value = text.trim();
  if (!value) return previous ?? "roman_ur";

  if (hasUrduScript(value)) return "ur";

  if (previous && SHORT_ACK.test(value.replace(/[.!?؟،,]+$/g, "").trim())) {
    return previous;
  }

  const detected = detectCustomerLanguage(value);
  if (!previous) {
    if (detected === "en" && !CLEAR_ENGLISH.test(value)) return "roman_ur";
    if (detected === "en" && /^(hi|hello|hey)\b/i.test(value)) return "roman_ur";
    return detected === "en" && value.split(/\s+/).length <= 4 && !CLEAR_ENGLISH.test(value)
      ? "roman_ur"
      : detected;
  }
  return detected;
}
