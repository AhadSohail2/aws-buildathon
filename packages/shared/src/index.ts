/** pg-boss queue for WhatsApp admin agent turns (producer: whatsapp app, consumer: worker). */
export const WHATSAPP_AGENT_QUEUE = "whatsapp-agent";

export type WhatsAppAgentJob = {
  tenantId: string;
  sessionId: string;
  messageId: string;
};

export type OrderSource = "storefront" | "whatsapp" | "manual";

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "dispatched"
  | "delivered"
  | "returned"
  | "cancelled";

export type PaymentMethod = "cod" | "prepaid";

export type NavItemKey =
  | "dashboard"
  | "orders"
  | "products"
  | "dispatch"
  | "tracking"
  | "customers"
  | "whatsapp"
  | "settings";

/** Format paisa (PKR × 100) as a PKR currency string. */
export function formatPkr(paisa: number): string {
  const rupees = paisa / 100;
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function toPaisa(rupees: number): number {
  return Math.round(rupees * 100);
}
