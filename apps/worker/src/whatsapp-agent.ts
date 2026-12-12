import { withTenant } from "@crackastore/db";
import {
  getStoreInstance,
  sendImageMessage,
  sendTextMessage,
} from "@crackastore/gateway";
import { runAdminTurn, runCustomerOrderTurn } from "@crackastore/mcp";
import type { WhatsAppAgentJob } from "@crackastore/shared";

const PLAIN_TEXT_TYPES = new Set(["conversation", "extendedTextMessage", "text"]);

/**
 * Load the inbound message and run the admin or customer agent turn.
 * Idempotent: both turn runners skip if AgentTurn is already replied.
 */
export async function processWhatsAppAgentJob(job: WhatsAppAgentJob): Promise<void> {
  const { tenantId, sessionId, messageId } = job;

  const message = await withTenant(tenantId, (tx) =>
    tx.message.findUnique({
      where: { id: messageId },
      select: {
        id: true,
        body: true,
        direction: true,
        fromMe: true,
        messageType: true,
        session: { select: { id: true, phone: true, participantRole: true } },
      },
    }),
  );

  if (!message) {
    console.warn(`[worker] whatsapp-agent: message ${messageId} not found`);
    return;
  }
  if (message.fromMe || message.direction !== "inbound") {
    console.warn(`[worker] whatsapp-agent: message ${messageId} is not inbound; skipping`);
    return;
  }
  if (message.session.id !== sessionId) {
    console.warn(`[worker] whatsapp-agent: session mismatch for ${messageId}; skipping`);
    return;
  }

  const phone = message.session.phone;
  const text = message.body?.trim() ?? "";
  const role = message.session.participantRole;

  if (role === "admin") {
    if (!text) {
      console.info(`[worker] whatsapp-agent: empty body on admin ${messageId}; skipping`);
      return;
    }

    const result = await runAdminTurn({
      storeId: tenantId,
      sessionId,
      inboundMessageId: messageId,
      actorPhone: phone,
      messageText: text,
      replyToAdmin: async (reply) => {
        await sendTextMessage({ tenantId, to: phone, text: reply });
      },
      sendWhatsApp: async ({ to, text: outbound }) => {
        await sendTextMessage({ tenantId, to, text: outbound });
      },
      sendWhatsAppImage: async ({ to, imageUrl, caption }) => {
        await sendImageMessage({ tenantId, to, imageUrl, caption });
      },
    });

    console.info(
      `[worker] whatsapp-agent: admin ${result.status}` +
        (result.status === "skipped" ? ` (${result.reason})` : "") +
        (result.status === "failed" ? ` (${result.error})` : "") +
        ` message=${messageId} session=${sessionId}`,
    );
    return;
  }

  if (role === "customer") {
    const nonText = !PLAIN_TEXT_TYPES.has(message.messageType);
    const result = await runCustomerOrderTurn({
      storeId: tenantId,
      sessionId,
      inboundMessageId: messageId,
      customerPhone: phone,
      messageText: text,
      nonText,
      replyToCustomer: async (reply) => {
        await sendTextMessage({ tenantId, to: phone, text: reply });
      },
      notifyOwner: async (outbound) => {
        const instance = await getStoreInstance(tenantId);
        if (!instance?.adminPhone) return;
        await sendTextMessage({ tenantId, to: instance.adminPhone, text: outbound });
      },
      sendWhatsAppImage: async ({ imageBase64, mimetype, caption }) => {
        await sendImageMessage({
          tenantId,
          to: phone,
          imageBase64,
          mimetype,
          caption,
        });
      },
    });

    console.info(
      `[worker] whatsapp-agent: customer ${result.status}` +
        (result.status === "skipped" ? ` (${result.reason})` : "") +
        (result.status === "failed" ? ` (${result.error})` : "") +
        ` message=${messageId} session=${sessionId}`,
    );
    return;
  }

  console.warn(
    `[worker] whatsapp-agent: unknown participantRole=${role} on ${messageId}; skipping`,
  );
}
