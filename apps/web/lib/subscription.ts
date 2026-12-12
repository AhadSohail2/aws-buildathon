/** WhatsApp number for subscription / plan upgrades (Pakistan, E.164 without +). */
export const SUBSCRIPTION_WHATSAPP = "923413737725";

export const SUBSCRIPTION_MESSAGE = "how can i get subscription";

/** Opens WhatsApp with a prefilled subscription message. */
export function subscriptionWhatsAppUrl(message = SUBSCRIPTION_MESSAGE) {
  return `https://wa.me/${SUBSCRIPTION_WHATSAPP}?text=${encodeURIComponent(message)}`;
}
