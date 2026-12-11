import type { MessageKey } from "../i18n/messages";

/** Big cities arrive faster. */
const FAST_CITIES = new Set(["Lahore", "Karachi", "Islamabad", "Rawalpindi", "Faisalabad"]);

export function deliveryDaysKey(city: string): Extract<MessageKey, "days23" | "days35"> {
  return FAST_CITIES.has(city) ? "days23" : "days35";
}
