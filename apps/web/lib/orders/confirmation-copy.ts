import type { OrderConfirmationEventType, OrderConfirmationStatus } from "@crackastore/db";

export const CONFIRMATION_STATUS_LABEL: Record<OrderConfirmationStatus, string> = {
  none: "No WhatsApp confirmation",
  pending_send: "Waiting to send",
  awaiting_reply: "Awaiting customer reply",
  reminded: "Reminder sent",
  confirmed: "Customer confirmed",
  needs_admin: "Needs your attention",
  no_reply: "No reply",
  cancelled: "Cancelled",
  send_failed: "WhatsApp send failed",
};

export const CONFIRMATION_EVENT_LABEL: Record<OrderConfirmationEventType, string> = {
  created: "Confirmation started",
  sent: "Confirmation message sent",
  reminder_sent: "Reminder sent",
  inbound: "Customer message",
  intent_classified: "Reply understood",
  address_updated: "Address updated",
  status_changed: "Status updated",
  escalated: "Escalated to the store",
  admin_notified: "Admin notified on WhatsApp",
  send_failed: "Send failed",
};
