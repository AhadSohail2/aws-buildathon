import { prisma, withTenant } from "@crackastore/db";
import { getStoreInstance, phonesMatch, sendTextMessage } from "@crackastore/gateway";
import {
  buildAddressUpdatedMessage,
  buildAdminEscalationMessage,
  buildAdminNoReplyMessage,
  buildCancelledMessage,
  buildConfirmedMessage,
  buildEscalationCustomerMessage,
  buildInitialConfirmationMessage,
  buildQuestionAnswer,
  buildReminderMessage,
  classifyCustomerReply,
  formatRs,
} from "@crackastore/mcp";
import type { OrderConfirmationJob } from "@crackastore/shared";
import {
  cancelOrderFromConfirmation,
  confirmCustomerOrder,
  escalateConfirmation,
  getConfirmationForOrder,
  listConfirmationsDueForNoReply,
  listConfirmationsDueForReminder,
  listConfirmationsPendingSend,
  markAdminNotifiedInTx,
  markConfirmationSendFailed,
  markConfirmationSent,
  markNoReply,
  markReminderSent,
  orderTotal,
  recordConfirmationReply,
  recordIntentClassifiedInTx,
  shouldRestartSilenceClock,
  toOrder,
  updateConfirmationAddress,
  type Order,
} from "@crackastore/store";

type LoadedConfirmation = NonNullable<Awaited<ReturnType<typeof loadConfirmation>>>;

async function loadConfirmation(tenantId: string, confirmationId: string) {
  return withTenant(tenantId, async (tx) => {
    const confirmation = await tx.orderConfirmation.findUnique({
      where: { id: confirmationId },
      include: {
        order: {
          include: {
            lines: true,
            events: { orderBy: { position: "asc" } },
            labels: { include: { label: { select: { id: true, name: true, color: true } } } },
          },
        },
      },
    });
    if (!confirmation) return null;
    const tenant = await tx.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true },
    });
    return {
      confirmation,
      order: toOrder(confirmation.order),
      storeName: tenant?.name ?? "Store",
    };
  });
}

function messageCtx(row: LoadedConfirmation) {
  return { storeName: row.storeName, order: row.order };
}

function classifyOrderFacts(order: Order) {
  return {
    orderNumber: order.number,
    customerName: order.customer.name,
    city: order.customer.city,
    address: order.customer.address,
    lines: order.lines.map((l) => ({ name: l.name, variant: l.variant, qty: l.qty })),
    totalLabel: formatRs(orderTotal(order)),
  };
}

async function notifyAdmin(tenantId: string, text: string): Promise<string | null> {
  const instance = await getStoreInstance(tenantId);
  if (!instance?.adminPhone) return null;
  const { message } = await sendTextMessage({
    tenantId,
    to: instance.adminPhone,
    text,
  });
  return message?.id ?? null;
}

/** Send or retry the initial confirmation WhatsApp for one row. */
export async function processConfirmationSend(input: {
  tenantId: string;
  confirmationId: string;
}): Promise<void> {
  const row = await loadConfirmation(input.tenantId, input.confirmationId);
  if (!row) {
    console.warn(`[worker] order-confirmation send: ${input.confirmationId} not found`);
    return;
  }

  const { confirmation, order } = row;
  if (confirmation.status === "confirmed" || confirmation.status === "cancelled") {
    console.info(`[worker] order-confirmation send: skip closed ${confirmation.status}`);
    return;
  }
  if (
    confirmation.status !== "pending_send" &&
    confirmation.status !== "send_failed"
  ) {
    console.info(`[worker] order-confirmation send: skip status ${confirmation.status}`);
    return;
  }

  const instance = await getStoreInstance(input.tenantId);
  if (!instance) {
    await markConfirmationSendFailed(input.tenantId, {
      confirmationId: confirmation.id,
      note: "WhatsApp is not connected for this store",
    });
    return;
  }

  if (phonesMatch(order.customer.phone, instance.adminPhone)) {
    await escalateConfirmation(input.tenantId, {
      confirmationId: confirmation.id,
      reason: "Customer phone is the store admin WhatsApp number",
    });
    return;
  }

  const text = buildInitialConfirmationMessage(messageCtx(row));
  try {
    const { message } = await sendTextMessage({
      tenantId: input.tenantId,
      to: order.customer.phone,
      text,
    });
    await markConfirmationSent(input.tenantId, {
      confirmationId: confirmation.id,
      sessionId: message?.sessionId ?? null,
      messageId: message?.id ?? null,
    });
    console.info(
      `[worker] order-confirmation send: ok #${order.number} confirmation=${confirmation.id}`,
    );
  } catch (error) {
    const note = error instanceof Error ? error.message : String(error);
    await markConfirmationSendFailed(input.tenantId, {
      confirmationId: confirmation.id,
      note,
    });
    console.error(
      `[worker] order-confirmation send: failed #${order.number}: ${note}`,
    );
  }
}

async function processConfirmationReminder(input: {
  tenantId: string;
  confirmationId: string;
}): Promise<void> {
  const row = await loadConfirmation(input.tenantId, input.confirmationId);
  if (!row) return;
  if (row.confirmation.status !== "awaiting_reply") return;

  const text = buildReminderMessage(
    messageCtx(row),
    row.confirmation.lastCustomerLanguage,
  );
  try {
    const { message } = await sendTextMessage({
      tenantId: input.tenantId,
      to: row.order.customer.phone,
      text,
    });
    await markReminderSent(input.tenantId, {
      confirmationId: row.confirmation.id,
      messageId: message?.id ?? null,
    });
    console.info(
      `[worker] order-confirmation reminder: ok #${row.order.number}`,
    );
  } catch (error) {
    console.error(
      `[worker] order-confirmation reminder failed #${row.order.number}:`,
      error instanceof Error ? error.message : error,
    );
  }
}

async function processConfirmationNoReply(input: {
  tenantId: string;
  confirmationId: string;
}): Promise<void> {
  const row = await loadConfirmation(input.tenantId, input.confirmationId);
  if (!row) return;
  if (
    row.confirmation.status !== "awaiting_reply" &&
    row.confirmation.status !== "reminded"
  ) {
    return;
  }

  const marked = await markNoReply(input.tenantId, {
    confirmationId: row.confirmation.id,
  });
  if (!marked.ok) return;

  try {
    const adminMessageId = await notifyAdmin(
      input.tenantId,
      buildAdminNoReplyMessage({
        storeName: row.storeName,
        orderNumber: row.order.number,
        customerName: row.order.customer.name,
        customerPhone: row.order.customer.phone,
      }),
    );
    if (adminMessageId) {
      await withTenant(input.tenantId, (tx) =>
        markAdminNotifiedInTx(tx, {
          confirmationId: row.confirmation.id,
          messageId: adminMessageId,
          note: "Admin notified: customer no reply",
        }),
      );
    }
  } catch (error) {
    console.error(
      `[worker] order-confirmation no-reply admin notify failed #${row.order.number}:`,
      error instanceof Error ? error.message : error,
    );
  }
}

/** Handle one inbound customer message for an open confirmation. */
export async function processConfirmationReply(input: {
  tenantId: string;
  confirmationId: string;
  messageId: string;
}): Promise<void> {
  const row = await loadConfirmation(input.tenantId, input.confirmationId);
  if (!row) {
    console.warn(`[worker] order-confirmation reply: confirmation missing`);
    return;
  }

  const inbound = await withTenant(input.tenantId, (tx) =>
    tx.message.findUnique({
      where: { id: input.messageId },
      select: { id: true, body: true, direction: true, fromMe: true, messageType: true },
    }),
  );
  if (!inbound || inbound.fromMe || inbound.direction !== "inbound") {
    console.warn(`[worker] order-confirmation reply: bad message ${input.messageId}`);
    return;
  }

  const already = await withTenant(input.tenantId, (tx) =>
    tx.orderConfirmationEvent.findFirst({
      where: { messageId: inbound.id },
      select: { id: true },
    }),
  );
  if (already) {
    console.info(`[worker] order-confirmation reply: already handled ${inbound.id}`);
    return;
  }

  const isText =
    inbound.messageType === "conversation" ||
    inbound.messageType === "extendedTextMessage" ||
    inbound.messageType === "text";
  const body = inbound.body?.trim() ?? "";

  if (!isText || !body) {
    await escalateAndNotify(row, input.tenantId, {
      reason: "Non-text customer message during confirmation",
      messageId: inbound.id,
      customerMessage: body || `[${inbound.messageType}]`,
      restartClock: false,
    });
    return;
  }

  if (
    row.confirmation.status === "cancelled" ||
    row.order.status === "cancelled"
  ) {
    return;
  }

  const classified = await classifyCustomerReply({
    message: body,
    order: classifyOrderFacts(row.order),
    previousLanguage: row.confirmation.lastCustomerLanguage,
  });

  await withTenant(input.tenantId, (tx) =>
    recordIntentClassifiedInTx(tx, {
      confirmationId: row.confirmation.id,
      intent: classified.intent,
      messageId: inbound.id,
      note: classified.reason ?? null,
      meta: {
        source: classified.source,
        language: classified.language,
        questionTopic: classified.questionTopic ?? null,
      },
    }),
  );

  const language = classified.language;

  if (classified.intent === "confirm") {
    await recordConfirmationReply(input.tenantId, {
      confirmationId: row.confirmation.id,
      messageId: inbound.id,
      body,
      language,
      restartClock: false,
    });
    const result = await confirmCustomerOrder(input.tenantId, {
      confirmationId: row.confirmation.id,
      messageId: inbound.id,
      language,
    });
    if (!result.ok) {
      console.error(`[worker] order-confirmation confirm failed: ${result.error}`);
      return;
    }
    await sendTextMessage({
      tenantId: input.tenantId,
      to: row.order.customer.phone,
      text: buildConfirmedMessage(messageCtx(row), language, result.alreadyPacked),
    });
    return;
  }

  if (classified.intent === "cancel") {
    await recordConfirmationReply(input.tenantId, {
      confirmationId: row.confirmation.id,
      messageId: inbound.id,
      body,
      language,
      restartClock: false,
    });
    const result = await cancelOrderFromConfirmation(input.tenantId, {
      confirmationId: row.confirmation.id,
      messageId: inbound.id,
      language,
      note: "Customer cancelled via WhatsApp",
    });
    if (!result.ok) {
      await escalateAndNotify(row, input.tenantId, {
        reason: result.error,
        messageId: inbound.id,
        customerMessage: body,
        language,
        restartClock: false,
      });
      return;
    }
    await sendTextMessage({
      tenantId: input.tenantId,
      to: row.order.customer.phone,
      text: buildCancelledMessage(messageCtx(row), language),
    });
    return;
  }

  if (classified.intent === "change_address" && classified.address) {
    const updated = await updateConfirmationAddress(input.tenantId, {
      confirmationId: row.confirmation.id,
      address: classified.address,
      messageId: inbound.id,
      language,
    });
    if (!updated.ok) {
      await escalateAndNotify(row, input.tenantId, {
        reason: updated.error,
        messageId: inbound.id,
        customerMessage: body,
        language,
        restartClock: false,
      });
      return;
    }
    const refreshed = await loadConfirmation(input.tenantId, row.confirmation.id);
    if (!refreshed) return;
    await sendTextMessage({
      tenantId: input.tenantId,
      to: refreshed.order.customer.phone,
      text: buildAddressUpdatedMessage(messageCtx(refreshed), language),
    });
    return;
  }

  if (classified.intent === "question" && classified.questionTopic) {
    await recordConfirmationReply(input.tenantId, {
      confirmationId: row.confirmation.id,
      messageId: inbound.id,
      body,
      language,
      restartClock: shouldRestartSilenceClock("question"),
    });
    const answer = buildQuestionAnswer(
      messageCtx(row),
      language,
      classified.questionTopic,
    );
    if (!answer) {
      await escalateAndNotify(row, input.tenantId, {
        reason: "Question could not be answered from order facts",
        messageId: inbound.id,
        customerMessage: body,
        language,
        restartClock: false,
      });
      return;
    }
    await sendTextMessage({
      tenantId: input.tenantId,
      to: row.order.customer.phone,
      text: answer,
    });
    return;
  }

  await escalateAndNotify(row, input.tenantId, {
    reason: classified.reason ?? "Customer request needs the store team",
    messageId: inbound.id,
    customerMessage: body,
    language,
    restartClock: false,
  });
}

async function escalateAndNotify(
  row: LoadedConfirmation,
  tenantId: string,
  input: {
    reason: string;
    messageId?: string | null;
    customerMessage?: string | null;
    language?: LoadedConfirmation["confirmation"]["lastCustomerLanguage"];
    restartClock: boolean;
  },
): Promise<void> {
  if (input.messageId) {
    await recordConfirmationReply(tenantId, {
      confirmationId: row.confirmation.id,
      messageId: input.messageId,
      body: input.customerMessage ?? null,
      language: input.language ?? row.confirmation.lastCustomerLanguage,
      restartClock: input.restartClock,
    });
  }

  const language =
    input.language ?? row.confirmation.lastCustomerLanguage ?? "roman_ur";

  await escalateConfirmation(tenantId, {
    confirmationId: row.confirmation.id,
    reason: input.reason,
    messageId: input.messageId,
    language,
    customerMessage: input.customerMessage,
  });

  await sendTextMessage({
    tenantId,
    to: row.order.customer.phone,
    text: buildEscalationCustomerMessage(messageCtx(row), language),
  });

  try {
    const adminMessageId = await notifyAdmin(
      tenantId,
      buildAdminEscalationMessage({
        storeName: row.storeName,
        orderNumber: row.order.number,
        customerName: row.order.customer.name,
        customerPhone: row.order.customer.phone,
        reason: input.reason,
        customerMessage: input.customerMessage,
      }),
    );
    if (adminMessageId) {
      await withTenant(tenantId, (tx) =>
        markAdminNotifiedInTx(tx, {
          confirmationId: row.confirmation.id,
          messageId: adminMessageId,
          note: "Admin notified: escalation",
        }),
      );
    }
  } catch (error) {
    console.error(
      `[worker] order-confirmation admin escalate notify failed #${row.order.number}:`,
      error instanceof Error ? error.message : error,
    );
  }
}

export async function processOrderConfirmationJob(job: OrderConfirmationJob): Promise<void> {
  if (job.type === "send") {
    await processConfirmationSend(job);
    return;
  }
  if (job.type === "reply") {
    await processConfirmationReply(job);
    return;
  }
}

/** Reminders, no-reply deadlines, and pending/failed initial sends. */
export async function runOrderConfirmationSweep(): Promise<{
  tenants: number;
  sends: number;
  reminders: number;
  noReplies: number;
}> {
  const report = { tenants: 0, sends: 0, reminders: 0, noReplies: 0 };
  const tenants = await prisma().tenant.findMany({ select: { id: true } });

  for (const { id: tenantId } of tenants) {
    report.tenants++;

    const pending = await listConfirmationsPendingSend(tenantId);
    for (const c of pending) {
      await processConfirmationSend({ tenantId, confirmationId: c.id });
      report.sends++;
    }

    const reminders = await listConfirmationsDueForReminder(tenantId);
    for (const c of reminders) {
      await processConfirmationReminder({ tenantId, confirmationId: c.id });
      report.reminders++;
    }

    const noReplies = await listConfirmationsDueForNoReply(tenantId);
    for (const c of noReplies) {
      await processConfirmationNoReply({ tenantId, confirmationId: c.id });
      report.noReplies++;
    }
  }

  return report;
}

/** Used by tests / debugging when a confirmation row exists. */
export async function getConfirmationSnapshot(tenantId: string, orderId: string) {
  return getConfirmationForOrder(tenantId, orderId);
}
