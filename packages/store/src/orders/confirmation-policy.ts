import type { OrderConfirmationStatus, ParcelStatus } from "@crackastore/db";
import { silenceDeadlines } from "./confirmation-internal";

export type SilenceClockRow = {
  status: OrderConfirmationStatus;
  remindAt: Date | null;
  noReplyAt: Date | null;
  reminderSentAt: Date | null;
};

/** Matches listConfirmationsDueForReminder. */
export function isReminderDue(row: SilenceClockRow, now: Date): boolean {
  return (
    row.status === "awaiting_reply" &&
    row.remindAt != null &&
    row.remindAt.getTime() <= now.getTime() &&
    row.reminderSentAt == null
  );
}

/** Matches listConfirmationsDueForNoReply. Reminder does not move noReplyAt. */
export function isNoReplyDue(row: SilenceClockRow, now: Date): boolean {
  return (
    (row.status === "awaiting_reply" || row.status === "reminded") &&
    row.noReplyAt != null &&
    row.noReplyAt.getTime() <= now.getTime()
  );
}

export type CustomerIntent =
  | "confirm"
  | "cancel"
  | "change_address"
  | "question"
  | "escalate";

/**
 * Whether a reply should start a fresh 3h / 6h silence window.
 * Confirm, cancel, and escalate stop the clock; questions and address updates restart it.
 */
export function shouldRestartSilenceClock(intent: CustomerIntent): boolean {
  return intent === "question" || intent === "change_address";
}

/** New deadlines when a reply restarts the clock (from the reply time). */
export function restartedSilenceDeadlines(replyAt: Date): {
  remindAt: Date;
  noReplyAt: Date;
} {
  return silenceDeadlines(replyAt);
}

/**
 * Customer WhatsApp confirm only flips confirmationStatus — never packed.
 * Merchant packing is a separate step.
 */
export function customerConfirmSetsPacked(): boolean {
  return false;
}

/** Auto-cancel (restock) is only safe while the parcel is still pending. */
export function canAutoCancelParcel(status: ParcelStatus | string): boolean {
  return status === "pending";
}

/** Pack requires a pending parcel; cancelled orders cannot be packed. */
export function canPackParcel(status: ParcelStatus | string): boolean {
  return status === "pending";
}
