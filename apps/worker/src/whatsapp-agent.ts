import { withTenant } from "@crackastore/db";
import { sendTextMessage } from "@crackastore/gateway";
import { runAdminTurn } from "@crackastore/mcp";
import type { WhatsAppAgentJob } from "@crackastore/shared";

/**
 * Load the inbound message and run the admin agent turn.
 * Idempotent: runAdminTurn skips if AgentTurn is already replied.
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
  if (message.session.participantRole !== "admin") {
    console.warn(`[worker] whatsapp-agent: message ${messageId} is not from admin; skipping`);
    return;
  }

  const text = message.body?.trim() ?? "";
  if (!text) {
    console.info(`[worker] whatsapp-agent: empty body on ${messageId}; skipping`);
    return;
  }

  const phone = message.session.phone;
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
  });

  console.info(
    `[worker] whatsapp-agent: ${result.status}` +
      (result.status === "skipped" ? ` (${result.reason})` : "") +
      (result.status === "failed" ? ` (${result.error})` : "") +
      ` message=${messageId} session=${sessionId}`,
  );
}
