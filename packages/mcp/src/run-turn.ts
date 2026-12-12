import { createMCPClient } from "@ai-sdk/mcp";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { withTenant, AgentTurnStatus } from "@crackastore/db";
import { generateText, stepCountIs, type ModelMessage } from "ai";
import type { StoreAgentContext } from "./context";
import { handlePendingOnInbound, type CommitPendingResult } from "./confirm";
import { loadSessionMessages } from "./history";
import { createAdminModel } from "./model";
import { fallbackReply, replyLanguage } from "./language";
import { extractInstagramDraftPreview } from "./instagram-preview";
import { buildAdminSystemPrompt } from "./prompt";
import { createAdminMcpServer } from "./server";

export type RunAdminTurnInput = {
  storeId: string;
  sessionId: string;
  inboundMessageId: string;
  actorPhone: string;
  messageText: string;
  /** Deliver the assistant’s final reply to the admin WhatsApp chat. */
  replyToAdmin: (text: string) => Promise<void>;
  /**
   * Outbound WhatsApp for send_whatsapp tool commits (injected gateway).
   * Defaults to no-op if omitted (tests).
   */
  sendWhatsApp?: (input: { to: string; text: string }) => Promise<void>;
  /**
   * Outbound image for Instagram draft previews (injected gateway).
   * Optional in tests; when missing, only the text reply is sent.
   */
  sendWhatsAppImage?: (input: {
    to: string;
    imageUrl: string;
    caption?: string;
  }) => Promise<void>;
};

export type RunAdminTurnResult =
  | { status: "skipped"; reason: string }
  | { status: "replied"; text: string; pending: CommitPendingResult }
  | { status: "failed"; error: string };

function digits(phone: string): string {
  return phone.replace(/\D/g, "");
}

/**
 * One admin WhatsApp turn: confirm/cancel pending writes, then LLM + MCP tools.
 */
export async function runAdminTurn(input: RunAdminTurnInput): Promise<RunAdminTurnResult> {
  const existing = await withTenant(input.storeId, (tx) =>
    tx.agentTurn.findUnique({ where: { inboundMessageId: input.inboundMessageId } }),
  );
  if (existing?.status === AgentTurnStatus.replied) {
    return { status: "skipped", reason: "already_replied" };
  }

  const storeMeta = await withTenant(input.storeId, async (tx) => {
    const instance = await tx.whatsAppInstance.findUnique({
      where: { tenantId: input.storeId },
      select: { adminPhone: true },
    });
    const tenant = await tx.tenant.findUnique({
      where: { id: input.storeId },
      select: { name: true },
    });
    return { adminPhone: instance?.adminPhone ?? null, storeName: tenant?.name ?? null };
  });

  if (!storeMeta.adminPhone || digits(storeMeta.adminPhone) !== digits(input.actorPhone)) {
    console.info(
      JSON.stringify({
        scope: "agent-turn",
        storeId: input.storeId,
        phone: input.actorPhone,
        event: "not_admin",
      }),
    );
    await upsertTurn(input, AgentTurnStatus.skipped, "not_admin");
    return { status: "skipped", reason: "not_admin" };
  }

  await upsertTurn(input, AgentTurnStatus.running);

  const ctx: StoreAgentContext = {
    storeId: input.storeId,
    sessionId: input.sessionId,
    actorPhone: input.actorPhone,
    sendWhatsApp: input.sendWhatsApp ?? (async () => {
      throw new Error("sendWhatsApp is not configured");
    }),
  };

  let pending: CommitPendingResult = { status: "none" };
  try {
    pending = await handlePendingOnInbound(ctx, input.messageText);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({ scope: "agent-turn", event: "pending_failed", error: message }));
    await failAndReply(input, message);
    return { status: "failed", error: message };
  }

  const server = createAdminMcpServer(ctx);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  // Server must connect before the client, or InMemoryTransport / tools() can hang.
  await server.connect(serverTransport);
  const mcpClient = await createMCPClient({ transport: clientTransport });

  try {
    const tools = await mcpClient.tools();
    const history = await loadSessionMessages(input.storeId, input.sessionId);
    const messages = buildModelMessages(history, pending);

    const result = await generateText({
      model: createAdminModel(),
      system: buildAdminSystemPrompt(storeMeta.storeName ?? undefined),
      messages,
      tools,
      stopWhen: stepCountIs(8),
    });

    let text = (result.text ?? "").trim() || fallbackForPending(pending, input.messageText);
    const preview = extractInstagramDraftPreview(result);
    if (preview && input.sendWhatsAppImage) {
      try {
        await input.sendWhatsAppImage({
          to: input.actorPhone,
          imageUrl: preview.imageUrl,
          caption: preview.caption,
        });
      } catch (imageError) {
        const imageMsg =
          imageError instanceof Error ? imageError.message : String(imageError);
        console.error(
          JSON.stringify({
            scope: "agent-turn",
            storeId: input.storeId,
            event: "instagram_preview_send_failed",
            error: imageMsg,
          }),
        );
        text = [text, "The photo could not be delivered."]
          .filter(Boolean)
          .join("\n\n");
      }
    }

    await input.replyToAdmin(text);
    await upsertTurn(input, AgentTurnStatus.replied);
    return { status: "replied", text, pending };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(
      JSON.stringify({
        scope: "agent-turn",
        storeId: input.storeId,
        event: "turn_failed",
        error: message,
      }),
    );
    try {
      await input.replyToAdmin(fallbackReply(input.messageText));
      await upsertTurn(input, AgentTurnStatus.failed, message);
    } catch (replyError) {
      const replyMsg = replyError instanceof Error ? replyError.message : String(replyError);
      await upsertTurn(input, AgentTurnStatus.failed, `${message}; reply: ${replyMsg}`);
    }
    return { status: "failed", error: message };
  } finally {
    try {
      await mcpClient.close();
    } catch {
      // ignore
    }
    try {
      await server.close();
    } catch {
      // ignore
    }
  }
}

function buildModelMessages(
  history: ModelMessage[],
  pending: CommitPendingResult,
): ModelMessage[] {
  const messages = [...history];
  if (pending.status === "committed") {
    messages.push({
      role: "user",
      content:
        `[System] The merchant confirmed. Action "${pending.toolName}" already ran. ` +
        `Result: ${JSON.stringify(pending.result)}. Summarize briefly in the merchant's language. ` +
        `If the result includes a sku, tell them that SKU. If ok is false, explain the error and do not say it was saved. ` +
        `Do not call that write tool again.`,
    });
  } else if (pending.status === "cancelled") {
    messages.push({
      role: "user",
      content: `[System] The merchant cancelled the pending action (${pending.summary}). Acknowledge briefly.`,
    });
  } else if (pending.status === "expired") {
    messages.push({
      role: "user",
      content:
        `[System] The merchant said YES but the pending action expired (${pending.summary}). ` +
        `Tell them to ask again so you can propose a fresh confirmation.`,
    });
  }
  return messages;
}

function fallbackForPending(pending: CommitPendingResult, message: string): string {
  const urdu = replyLanguage(message) === "ur";
  if (pending.status === "committed") {
    return urdu ? "Ho gaya. Action complete ho gaya." : "Done. The action is complete.";
  }
  if (pending.status === "cancelled") {
    return urdu ? "Theek hai. Yeh action cancel ho gaya." : "Understood. That action was cancelled.";
  }
  if (pending.status === "expired") {
    return urdu
      ? "Confirmation expire ho gayi. Barah-e-karam dobara request karein."
      : "That confirmation has expired. Please ask again so I can prepare a fresh one.";
  }
  return fallbackReply(message);
}

async function failAndReply(input: RunAdminTurnInput, error: string): Promise<void> {
  try {
    await input.replyToAdmin(fallbackReply(input.messageText));
  } catch {
    // ignore secondary failure
  }
  await upsertTurn(input, AgentTurnStatus.failed, error);
}

async function upsertTurn(
  input: RunAdminTurnInput,
  status: (typeof AgentTurnStatus)[keyof typeof AgentTurnStatus],
  error?: string,
): Promise<void> {
  await withTenant(input.storeId, (tx) =>
    tx.agentTurn.upsert({
      where: { inboundMessageId: input.inboundMessageId },
      create: {
        tenantId: input.storeId,
        sessionId: input.sessionId,
        inboundMessageId: input.inboundMessageId,
        status,
        error: error?.slice(0, 2000),
      },
      update: {
        status,
        error: error?.slice(0, 2000) ?? null,
      },
    }),
  );
}
