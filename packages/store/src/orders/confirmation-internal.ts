import type {
  ConfirmationLanguage,
  OrderConfirmationEventType,
  OrderConfirmationStatus,
  Prisma,
  Tx,
} from "@crackastore/db";

export const REMIND_AFTER_MS = 3 * 60 * 60 * 1000;
export const NO_REPLY_AFTER_MS = 6 * 60 * 60 * 1000;
/** How long we keep retrying an initial WhatsApp send that failed. */
export const SEND_RETRY_WINDOW_MS = 30 * 60 * 1000;

/** Statuses where inbound customer messages still belong to this confirmation. */
export const OPEN_CONFIRMATION_STATUSES: OrderConfirmationStatus[] = [
  "pending_send",
  "awaiting_reply",
  "reminded",
  "needs_admin",
  "no_reply",
  "send_failed",
];

export function silenceDeadlines(from: Date): { remindAt: Date; noReplyAt: Date } {
  const start = from.getTime();
  return {
    remindAt: new Date(start + REMIND_AFTER_MS),
    noReplyAt: new Date(start + NO_REPLY_AFTER_MS),
  };
}

export async function appendConfirmationEvent(
  tx: Tx,
  input: {
    tenantId: string;
    confirmationId: string;
    type: OrderConfirmationEventType;
    intent?: string | null;
    note?: string | null;
    messageId?: string | null;
    meta?: Prisma.InputJsonValue;
  },
): Promise<void> {
  await tx.orderConfirmationEvent.create({
    data: {
      tenantId: input.tenantId,
      confirmationId: input.confirmationId,
      type: input.type,
      intent: input.intent ?? null,
      note: input.note ?? null,
      messageId: input.messageId ?? null,
      meta: input.meta,
    },
  });
}

/** Mirror confirmation status onto Order and clear silence timers when closing. */
export async function syncConfirmationStatus(
  tx: Tx,
  input: {
    orderId: string;
    confirmationId: string;
    tenantId: string;
    status: OrderConfirmationStatus;
    needsAttention?: boolean;
    escalationReason?: string | null;
    lastCustomerLanguage?: ConfirmationLanguage | null;
    sessionId?: string | null;
    remindAt?: Date | null;
    noReplyAt?: Date | null;
    firstMessageSentAt?: Date | null;
    reminderSentAt?: Date | null;
    lastCustomerReplyAt?: Date | null;
    closedAt?: Date | null;
    clearTimers?: boolean;
  },
): Promise<void> {
  const clear = input.clearTimers === true;
  await tx.orderConfirmation.update({
    where: { id: input.confirmationId },
    data: {
      status: input.status,
      ...(input.needsAttention !== undefined ? { needsAttention: input.needsAttention } : {}),
      ...(input.escalationReason !== undefined ? { escalationReason: input.escalationReason } : {}),
      ...(input.lastCustomerLanguage !== undefined
        ? { lastCustomerLanguage: input.lastCustomerLanguage }
        : {}),
      ...(input.sessionId !== undefined ? { sessionId: input.sessionId } : {}),
      ...(input.firstMessageSentAt !== undefined
        ? { firstMessageSentAt: input.firstMessageSentAt }
        : {}),
      ...(input.reminderSentAt !== undefined ? { reminderSentAt: input.reminderSentAt } : {}),
      ...(input.lastCustomerReplyAt !== undefined
        ? { lastCustomerReplyAt: input.lastCustomerReplyAt }
        : {}),
      ...(input.closedAt !== undefined ? { closedAt: input.closedAt } : {}),
      ...(clear
        ? { remindAt: null, noReplyAt: null }
        : {
            ...(input.remindAt !== undefined ? { remindAt: input.remindAt } : {}),
            ...(input.noReplyAt !== undefined ? { noReplyAt: input.noReplyAt } : {}),
          }),
    },
  });

  await tx.order.update({
    where: { id: input.orderId },
    data: { confirmationStatus: input.status },
  });
}

export async function closeConfirmationForOrderTx(
  tx: Tx,
  input: {
    orderId: string;
    status: Extract<OrderConfirmationStatus, "cancelled" | "confirmed">;
    note?: string | null;
    messageId?: string | null;
    language?: ConfirmationLanguage | null;
  },
): Promise<void> {
  const row = await tx.orderConfirmation.findUnique({ where: { orderId: input.orderId } });
  if (!row) return;
  if (row.status === input.status) return;

  await syncConfirmationStatus(tx, {
    orderId: input.orderId,
    confirmationId: row.id,
    tenantId: row.tenantId,
    status: input.status,
    needsAttention: false,
    lastCustomerLanguage: input.language,
    closedAt: new Date(),
    clearTimers: true,
  });

  await appendConfirmationEvent(tx, {
    tenantId: row.tenantId,
    confirmationId: row.id,
    type: "status_changed",
    note: input.note ?? `Status → ${input.status}`,
    messageId: input.messageId,
    meta: { from: row.status, to: input.status },
  });
}
