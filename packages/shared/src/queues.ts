/** pg-boss queue for WhatsApp admin agent turns (producer: whatsapp app, consumer: worker). */
export const WHATSAPP_AGENT_QUEUE = "whatsapp-agent";

export type WhatsAppAgentJob = {
  tenantId: string;
  sessionId: string;
  messageId: string;
};

/** pg-boss queue for website order WhatsApp confirmation (send + customer replies). */
export const ORDER_CONFIRMATION_QUEUE = "order-confirmation";

/** Cron queue: reminders at 3h, no-reply at 6h, retry pending sends. */
export const ORDER_CONFIRMATION_SWEEP_QUEUE = "order-confirmation-sweep";

export type OrderConfirmationSendJob = {
  type: "send";
  tenantId: string;
  confirmationId: string;
};

export type OrderConfirmationReplyJob = {
  type: "reply";
  tenantId: string;
  confirmationId: string;
  messageId: string;
};

export type OrderConfirmationJob = OrderConfirmationSendJob | OrderConfirmationReplyJob;
