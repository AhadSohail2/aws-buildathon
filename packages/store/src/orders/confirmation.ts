import {
  withTenant,
  type ConfirmationLanguage,
  type OrderConfirmation,
  type OrderConfirmationEvent,
  type Prisma,
  type Tx,
} from "@crackastore/db";
import { normalisePkMobile } from "../phone";
import { cancelPendingOrderInTx } from "./cancel";
import {
  OPEN_CONFIRMATION_STATUSES,
  SEND_RETRY_WINDOW_MS,
  appendConfirmationEvent,
  closeConfirmationForOrderTx,
  silenceDeadlines,
  syncConfirmationStatus,
} from "./confirmation-internal";

export {
  NO_REPLY_AFTER_MS,
  OPEN_CONFIRMATION_STATUSES,
  REMIND_AFTER_MS,
  SEND_RETRY_WINDOW_MS,
  silenceDeadlines,
} from "./confirmation-internal";

export {
  isReminderDue,
  isNoReplyDue,
  shouldRestartSilenceClock,
  restartedSilenceDeadlines,
  customerConfirmSetsPacked,
  canAutoCancelParcel,
  canPackParcel,
  type CustomerIntent,
  type SilenceClockRow,
} from "./confirmation-policy";

export type ConfirmationResult<T = void> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

function asJson(value: Record<string, unknown>): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

export async function createOrderConfirmationInTx(
  tx: Tx,
  input: { tenantId: string; orderId: string },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation }>> {
  const order = await tx.order.findFirst({
    where: { id: input.orderId },
    select: { id: true, source: true, confirmationStatus: true, status: true },
  });
  if (!order) return { ok: false, error: "Order not found" };
  if (order.status === "cancelled") return { ok: false, error: "Order is cancelled" };

  const existing = await tx.orderConfirmation.findUnique({ where: { orderId: order.id } });
  if (existing) return { ok: true, confirmation: existing };

  const confirmation = await tx.orderConfirmation.create({
    data: {
      tenantId: input.tenantId,
      orderId: order.id,
      status: "pending_send",
    },
  });
  await tx.order.update({
    where: { id: order.id },
    data: { confirmationStatus: "pending_send" },
  });
  await appendConfirmationEvent(tx, {
    tenantId: input.tenantId,
    confirmationId: confirmation.id,
    type: "created",
    note: "Confirmation created",
  });
  return { ok: true, confirmation };
}

export async function createOrderConfirmation(
  tenantId: string,
  orderId: string,
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation }>> {
  return withTenant(tenantId, (tx) => createOrderConfirmationInTx(tx, { tenantId, orderId }));
}

export async function markConfirmationSentInTx(
  tx: Tx,
  input: {
    confirmationId: string;
    sessionId?: string | null;
    messageId?: string | null;
    now?: Date;
  },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation }>> {
  const row = await tx.orderConfirmation.findUnique({ where: { id: input.confirmationId } });
  if (!row) return { ok: false, error: "Confirmation not found" };
  if (row.status === "cancelled" || row.status === "confirmed") {
    return { ok: false, error: `Confirmation is already ${row.status}` };
  }

  const now = input.now ?? new Date();
  const deadlines = silenceDeadlines(now);
  await syncConfirmationStatus(tx, {
    orderId: row.orderId,
    confirmationId: row.id,
    tenantId: row.tenantId,
    status: "awaiting_reply",
    needsAttention: false,
    sessionId: input.sessionId ?? row.sessionId,
    firstMessageSentAt: row.firstMessageSentAt ?? now,
    remindAt: deadlines.remindAt,
    noReplyAt: deadlines.noReplyAt,
    closedAt: null,
  });
  await appendConfirmationEvent(tx, {
    tenantId: row.tenantId,
    confirmationId: row.id,
    type: "sent",
    note: "Initial confirmation message sent",
    messageId: input.messageId,
    meta: asJson({ remindAt: deadlines.remindAt.toISOString(), noReplyAt: deadlines.noReplyAt.toISOString() }),
  });

  const confirmation = await tx.orderConfirmation.findUniqueOrThrow({ where: { id: row.id } });
  return { ok: true, confirmation };
}

export async function markConfirmationSent(
  tenantId: string,
  input: {
    confirmationId: string;
    sessionId?: string | null;
    messageId?: string | null;
    now?: Date;
  },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation }>> {
  return withTenant(tenantId, (tx) => markConfirmationSentInTx(tx, input));
}

export async function markConfirmationSendFailedInTx(
  tx: Tx,
  input: { confirmationId: string; note?: string | null; messageId?: string | null },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation }>> {
  const row = await tx.orderConfirmation.findUnique({ where: { id: input.confirmationId } });
  if (!row) return { ok: false, error: "Confirmation not found" };
  if (row.status === "cancelled" || row.status === "confirmed") {
    return { ok: false, error: `Confirmation is already ${row.status}` };
  }

  await syncConfirmationStatus(tx, {
    orderId: row.orderId,
    confirmationId: row.id,
    tenantId: row.tenantId,
    status: "send_failed",
    needsAttention: true,
    clearTimers: true,
  });
  await appendConfirmationEvent(tx, {
    tenantId: row.tenantId,
    confirmationId: row.id,
    type: "send_failed",
    note: input.note ?? "Failed to send confirmation message",
    messageId: input.messageId,
  });

  const confirmation = await tx.orderConfirmation.findUniqueOrThrow({ where: { id: row.id } });
  return { ok: true, confirmation };
}

export async function markConfirmationSendFailed(
  tenantId: string,
  input: { confirmationId: string; note?: string | null; messageId?: string | null },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation }>> {
  return withTenant(tenantId, (tx) => markConfirmationSendFailedInTx(tx, input));
}

export async function confirmCustomerOrderInTx(
  tx: Tx,
  input: {
    orderId?: string;
    confirmationId?: string;
    messageId?: string | null;
    language?: ConfirmationLanguage | null;
    note?: string | null;
  },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation; alreadyPacked: boolean }>> {
  const row = input.confirmationId
    ? await tx.orderConfirmation.findUnique({ where: { id: input.confirmationId } })
    : input.orderId
      ? await tx.orderConfirmation.findUnique({ where: { orderId: input.orderId } })
      : null;
  if (!row) return { ok: false, error: "Confirmation not found" };
  if (row.status === "cancelled") return { ok: false, error: "Order confirmation was cancelled" };

  const order = await tx.order.findFirstOrThrow({
    where: { id: row.orderId },
    select: { id: true, status: true, packed: true },
  });
  if (order.status === "cancelled") return { ok: false, error: "Order is cancelled" };

  if (row.status !== "confirmed") {
    await closeConfirmationForOrderTx(tx, {
      orderId: row.orderId,
      status: "confirmed",
      note: input.note ?? "Customer confirmed the order",
      messageId: input.messageId,
      language: input.language,
    });
  }

  const confirmation = await tx.orderConfirmation.findUniqueOrThrow({ where: { id: row.id } });
  return { ok: true, confirmation, alreadyPacked: order.packed };
}

export async function confirmCustomerOrder(
  tenantId: string,
  input: {
    orderId?: string;
    confirmationId?: string;
    messageId?: string | null;
    language?: ConfirmationLanguage | null;
    note?: string | null;
  },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation; alreadyPacked: boolean }>> {
  return withTenant(tenantId, (tx) => confirmCustomerOrderInTx(tx, input));
}

export async function cancelOrderFromConfirmationInTx(
  tx: Tx,
  input: {
    orderId?: string;
    confirmationId?: string;
    messageId?: string | null;
    language?: ConfirmationLanguage | null;
    note?: string | null;
  },
): Promise<ConfirmationResult<{ orderId: string; number: number }>> {
  const row = input.confirmationId
    ? await tx.orderConfirmation.findUnique({ where: { id: input.confirmationId } })
    : input.orderId
      ? await tx.orderConfirmation.findUnique({ where: { orderId: input.orderId } })
      : null;

  const orderId = row?.orderId ?? input.orderId;
  if (!orderId) return { ok: false, error: "Confirmation not found" };

  const cancelled = await cancelPendingOrderInTx(tx, {
    orderId,
    cancelledBy: "customer",
    note: input.note ?? null,
  });
  if (!cancelled.ok) return cancelled;

  if (row && input.messageId) {
    await appendConfirmationEvent(tx, {
      tenantId: row.tenantId,
      confirmationId: row.id,
      type: "inbound",
      note: "Customer cancel message",
      messageId: input.messageId,
      meta: input.language ? asJson({ language: input.language }) : undefined,
    });
  }

  return { ok: true, orderId: cancelled.orderId, number: cancelled.number };
}

export async function cancelOrderFromConfirmation(
  tenantId: string,
  input: {
    orderId?: string;
    confirmationId?: string;
    messageId?: string | null;
    language?: ConfirmationLanguage | null;
    note?: string | null;
  },
): Promise<ConfirmationResult<{ orderId: string; number: number }>> {
  return withTenant(tenantId, (tx) => cancelOrderFromConfirmationInTx(tx, input));
}

export async function updateConfirmationAddressInTx(
  tx: Tx,
  input: {
    orderId?: string;
    confirmationId?: string;
    address: string;
    messageId?: string | null;
    language?: ConfirmationLanguage | null;
    now?: Date;
  },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation; address: string }>> {
  const address = input.address.trim();
  if (address.length < 8) return { ok: false, error: "Address is too short" };

  const row = input.confirmationId
    ? await tx.orderConfirmation.findUnique({ where: { id: input.confirmationId } })
    : input.orderId
      ? await tx.orderConfirmation.findUnique({ where: { orderId: input.orderId } })
      : null;
  if (!row) return { ok: false, error: "Confirmation not found" };
  if (row.status === "cancelled") return { ok: false, error: "Confirmation is cancelled" };

  const order = await tx.order.findFirstOrThrow({
    where: { id: row.orderId },
    select: { id: true, status: true, packed: true, customerAddress: true },
  });
  if (order.status !== "pending") {
    return { ok: false, error: "Address can only change before courier booking" };
  }

  const previous = order.customerAddress;
  await tx.order.update({
    where: { id: order.id },
    data: { customerAddress: address },
  });

  const now = input.now ?? new Date();
  const deadlines = silenceDeadlines(now);
  await syncConfirmationStatus(tx, {
    orderId: row.orderId,
    confirmationId: row.id,
    tenantId: row.tenantId,
    status: "awaiting_reply",
    needsAttention: false,
    escalationReason: null,
    lastCustomerLanguage: input.language,
    lastCustomerReplyAt: now,
    remindAt: deadlines.remindAt,
    noReplyAt: deadlines.noReplyAt,
    closedAt: null,
  });
  await appendConfirmationEvent(tx, {
    tenantId: row.tenantId,
    confirmationId: row.id,
    type: "address_updated",
    note: "Delivery address updated",
    messageId: input.messageId,
    meta: asJson({ previous, address }),
  });
  await appendConfirmationEvent(tx, {
    tenantId: row.tenantId,
    confirmationId: row.id,
    type: "status_changed",
    note: "Waiting for confirmation after address change",
    meta: asJson({ from: row.status, to: "awaiting_reply" }),
  });

  const confirmation = await tx.orderConfirmation.findUniqueOrThrow({ where: { id: row.id } });
  return { ok: true, confirmation, address };
}

export async function updateConfirmationAddress(
  tenantId: string,
  input: {
    orderId?: string;
    confirmationId?: string;
    address: string;
    messageId?: string | null;
    language?: ConfirmationLanguage | null;
    now?: Date;
  },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation; address: string }>> {
  return withTenant(tenantId, (tx) => updateConfirmationAddressInTx(tx, input));
}

export async function escalateConfirmationInTx(
  tx: Tx,
  input: {
    orderId?: string;
    confirmationId?: string;
    reason: string;
    messageId?: string | null;
    language?: ConfirmationLanguage | null;
    customerMessage?: string | null;
  },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation }>> {
  const reason = input.reason.trim();
  if (!reason) return { ok: false, error: "Escalation reason is required" };

  const row = input.confirmationId
    ? await tx.orderConfirmation.findUnique({ where: { id: input.confirmationId } })
    : input.orderId
      ? await tx.orderConfirmation.findUnique({ where: { orderId: input.orderId } })
      : null;
  if (!row) return { ok: false, error: "Confirmation not found" };
  if (row.status === "cancelled") return { ok: false, error: "Confirmation is cancelled" };

  const now = new Date();
  await syncConfirmationStatus(tx, {
    orderId: row.orderId,
    confirmationId: row.id,
    tenantId: row.tenantId,
    status: "needs_admin",
    needsAttention: true,
    escalationReason: reason.slice(0, 500),
    lastCustomerLanguage: input.language,
    lastCustomerReplyAt: now,
    clearTimers: true,
    closedAt: null,
  });
  await appendConfirmationEvent(tx, {
    tenantId: row.tenantId,
    confirmationId: row.id,
    type: "escalated",
    note: reason.slice(0, 500),
    messageId: input.messageId,
    meta: asJson({
      customerMessage: input.customerMessage?.slice(0, 1000) ?? null,
      language: input.language ?? null,
    }),
  });
  await appendConfirmationEvent(tx, {
    tenantId: row.tenantId,
    confirmationId: row.id,
    type: "status_changed",
    note: "Needs admin attention",
    meta: asJson({ from: row.status, to: "needs_admin" }),
  });

  const confirmation = await tx.orderConfirmation.findUniqueOrThrow({ where: { id: row.id } });
  return { ok: true, confirmation };
}

export async function escalateConfirmation(
  tenantId: string,
  input: {
    orderId?: string;
    confirmationId?: string;
    reason: string;
    messageId?: string | null;
    language?: ConfirmationLanguage | null;
    customerMessage?: string | null;
  },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation }>> {
  return withTenant(tenantId, (tx) => escalateConfirmationInTx(tx, input));
}

export async function recordConfirmationReplyInTx(
  tx: Tx,
  input: {
    confirmationId: string;
    messageId?: string | null;
    body?: string | null;
    language?: ConfirmationLanguage | null;
    /** Restart the 3h / 6h silence clock (questions, unclear, address already handled separately). */
    restartClock: boolean;
    now?: Date;
  },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation }>> {
  const row = await tx.orderConfirmation.findUnique({ where: { id: input.confirmationId } });
  if (!row) return { ok: false, error: "Confirmation not found" };
  if (row.status === "cancelled" || row.status === "confirmed") {
    await appendConfirmationEvent(tx, {
      tenantId: row.tenantId,
      confirmationId: row.id,
      type: "inbound",
      note: "Inbound after confirmation closed",
      messageId: input.messageId,
      meta: asJson({ body: input.body?.slice(0, 1000) ?? null, status: row.status }),
    });
    return { ok: true, confirmation: row };
  }

  if (input.messageId) {
    const dup = await tx.orderConfirmationEvent.findFirst({
      where: { confirmationId: row.id, messageId: input.messageId },
      select: { id: true },
    });
    if (dup) return { ok: true, confirmation: row };
  }

  const now = input.now ?? new Date();
  const deadlines = input.restartClock ? silenceDeadlines(now) : null;

  await syncConfirmationStatus(tx, {
    orderId: row.orderId,
    confirmationId: row.id,
    tenantId: row.tenantId,
    status: input.restartClock
      ? "awaiting_reply"
      : row.status === "reminded"
        ? "reminded"
        : row.status,
    lastCustomerLanguage: input.language,
    lastCustomerReplyAt: now,
    ...(deadlines
      ? { remindAt: deadlines.remindAt, noReplyAt: deadlines.noReplyAt, closedAt: null }
      : {}),
  });

  await appendConfirmationEvent(tx, {
    tenantId: row.tenantId,
    confirmationId: row.id,
    type: "inbound",
    note: "Customer reply",
    messageId: input.messageId,
    meta: asJson({
      body: input.body?.slice(0, 1000) ?? null,
      language: input.language ?? null,
      restartClock: input.restartClock,
    }),
  });

  const confirmation = await tx.orderConfirmation.findUniqueOrThrow({ where: { id: row.id } });
  return { ok: true, confirmation };
}

export async function recordConfirmationReply(
  tenantId: string,
  input: {
    confirmationId: string;
    messageId?: string | null;
    body?: string | null;
    language?: ConfirmationLanguage | null;
    restartClock: boolean;
    now?: Date;
  },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation }>> {
  return withTenant(tenantId, (tx) => recordConfirmationReplyInTx(tx, input));
}

export async function markReminderSentInTx(
  tx: Tx,
  input: { confirmationId: string; messageId?: string | null; now?: Date },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation }>> {
  const row = await tx.orderConfirmation.findUnique({ where: { id: input.confirmationId } });
  if (!row) return { ok: false, error: "Confirmation not found" };
  if (row.status !== "awaiting_reply" && row.status !== "pending_send") {
    return { ok: false, error: `Cannot remind from status ${row.status}` };
  }

  const now = input.now ?? new Date();
  await syncConfirmationStatus(tx, {
    orderId: row.orderId,
    confirmationId: row.id,
    tenantId: row.tenantId,
    status: "reminded",
    reminderSentAt: now,
    // Keep original noReplyAt; clear remindAt so the sweep does not re-send.
    remindAt: null,
    noReplyAt: row.noReplyAt,
  });
  await appendConfirmationEvent(tx, {
    tenantId: row.tenantId,
    confirmationId: row.id,
    type: "reminder_sent",
    note: "Reminder sent after no reply",
    messageId: input.messageId,
  });

  const confirmation = await tx.orderConfirmation.findUniqueOrThrow({ where: { id: row.id } });
  return { ok: true, confirmation };
}

export async function markReminderSent(
  tenantId: string,
  input: { confirmationId: string; messageId?: string | null; now?: Date },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation }>> {
  return withTenant(tenantId, (tx) => markReminderSentInTx(tx, input));
}

export async function markNoReplyInTx(
  tx: Tx,
  input: { confirmationId: string; now?: Date },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation }>> {
  const row = await tx.orderConfirmation.findUnique({ where: { id: input.confirmationId } });
  if (!row) return { ok: false, error: "Confirmation not found" };
  if (row.status === "confirmed" || row.status === "cancelled") {
    return { ok: false, error: `Confirmation is already ${row.status}` };
  }
  if (row.status === "no_reply") {
    return { ok: true, confirmation: row };
  }

  await syncConfirmationStatus(tx, {
    orderId: row.orderId,
    confirmationId: row.id,
    tenantId: row.tenantId,
    status: "no_reply",
    needsAttention: true,
    clearTimers: true,
    closedAt: null,
  });
  await appendConfirmationEvent(tx, {
    tenantId: row.tenantId,
    confirmationId: row.id,
    type: "status_changed",
    note: "No reply after reminder window",
    meta: asJson({ from: row.status, to: "no_reply" }),
  });

  const confirmation = await tx.orderConfirmation.findUniqueOrThrow({ where: { id: row.id } });
  return { ok: true, confirmation };
}

export async function markNoReply(
  tenantId: string,
  input: { confirmationId: string; now?: Date },
): Promise<ConfirmationResult<{ confirmation: OrderConfirmation }>> {
  return withTenant(tenantId, (tx) => markNoReplyInTx(tx, input));
}

export async function markAdminNotifiedInTx(
  tx: Tx,
  input: { confirmationId: string; messageId?: string | null; note?: string | null },
): Promise<void> {
  const row = await tx.orderConfirmation.findUnique({ where: { id: input.confirmationId } });
  if (!row) return;
  await appendConfirmationEvent(tx, {
    tenantId: row.tenantId,
    confirmationId: row.id,
    type: "admin_notified",
    note: input.note ?? "Admin notified on WhatsApp",
    messageId: input.messageId,
  });
}

export async function getConfirmationForOrder(
  tenantId: string,
  orderId: string,
): Promise<(OrderConfirmation & { events: OrderConfirmationEvent[] }) | null> {
  return withTenant(tenantId, (tx) =>
    tx.orderConfirmation.findUnique({
      where: { orderId },
      include: { events: { orderBy: { createdAt: "asc" } } },
    }),
  );
}

export async function confirmationMessageAlreadyHandled(
  tenantId: string,
  messageId: string,
): Promise<boolean> {
  return withTenant(tenantId, async (tx) => {
    const hit = await tx.orderConfirmationEvent.findFirst({
      where: { messageId },
      select: { id: true },
    });
    return Boolean(hit);
  });
}

/** Pull a likely order number from customer text ("#1001", "order 1001"). */
export function extractOrderNumberHint(text: string): number | null {
  const match = text.match(/(?:order\s*#?\s*|#)(\d{3,7})\b/i) ?? text.match(/\b(\d{4,7})\b/);
  if (!match?.[1]) return null;
  const n = Number(match[1]);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Open confirmation for this phone. Prefer an order number mentioned in the
 * message when it matches; otherwise the one we last messaged about.
 * `phone` may be store format or WhatsApp digits.
 */
export async function findOpenConfirmationForPhone(
  tenantId: string,
  phone: string,
  opts?: { preferOrderNumber?: number | null },
): Promise<
  | (OrderConfirmation & {
      order: { id: string; number: number; customerName: string; customerPhone: string };
    })
  | null
> {
  const storePhone = normalisePkMobile(phone);
  if (!storePhone) return null;

  return withTenant(tenantId, async (tx) => {
    const rows = await tx.orderConfirmation.findMany({
      where: {
        status: { in: OPEN_CONFIRMATION_STATUSES },
        order: { customerPhone: storePhone },
      },
      include: {
        order: {
          select: {
            id: true,
            number: true,
            customerName: true,
            customerPhone: true,
          },
        },
      },
      orderBy: [{ firstMessageSentAt: "desc" }, { createdAt: "desc" }],
      take: 10,
    });
    if (opts?.preferOrderNumber != null) {
      const hinted = rows.find((r) => r.order.number === opts.preferOrderNumber);
      if (hinted) return hinted;
    }
    return rows[0] ?? null;
  });
}

export async function listConfirmationsDueForReminder(
  tenantId: string,
  now = new Date(),
): Promise<OrderConfirmation[]> {
  return withTenant(tenantId, (tx) =>
    tx.orderConfirmation.findMany({
      where: {
        status: "awaiting_reply",
        remindAt: { lte: now },
        reminderSentAt: null,
      },
      orderBy: { remindAt: "asc" },
      take: 100,
    }),
  );
}

export async function listConfirmationsDueForNoReply(
  tenantId: string,
  now = new Date(),
): Promise<OrderConfirmation[]> {
  return withTenant(tenantId, (tx) =>
    tx.orderConfirmation.findMany({
      where: {
        status: { in: ["awaiting_reply", "reminded"] },
        noReplyAt: { lte: now },
      },
      orderBy: { noReplyAt: "asc" },
      take: 100,
    }),
  );
}

export async function listConfirmationsPendingSend(
  tenantId: string,
  now = new Date(),
): Promise<OrderConfirmation[]> {
  const retryAfter = new Date(now.getTime() - SEND_RETRY_WINDOW_MS);
  return withTenant(tenantId, (tx) =>
    tx.orderConfirmation.findMany({
      where: {
        OR: [
          { status: "pending_send" },
          { status: "send_failed", createdAt: { gte: retryAfter } },
        ],
      },
      orderBy: { createdAt: "asc" },
      take: 100,
    }),
  );
}

export async function recordIntentClassifiedInTx(
  tx: Tx,
  input: {
    confirmationId: string;
    intent: string;
    messageId?: string | null;
    note?: string | null;
    meta?: Record<string, unknown>;
  },
): Promise<void> {
  const row = await tx.orderConfirmation.findUnique({ where: { id: input.confirmationId } });
  if (!row) return;
  await appendConfirmationEvent(tx, {
    tenantId: row.tenantId,
    confirmationId: row.id,
    type: "intent_classified",
    intent: input.intent,
    note: input.note ?? null,
    messageId: input.messageId,
    meta: input.meta ? asJson(input.meta) : undefined,
  });
}
