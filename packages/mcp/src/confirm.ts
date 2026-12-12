import { withTenant, type AgentPendingAction, type Prisma } from "@crackastore/db";
import { bookParcelsForStore, createProduct, packOrder } from "@crackastore/store";
import type { StoreAgentContext } from "./context";
import { auditedToolCall } from "./audit";

const asJson = (value: Record<string, unknown>): Prisma.InputJsonValue =>
  value as Prisma.InputJsonValue;

export const PENDING_TTL_MS = 10 * 60 * 1000;

const CONFIRM_PHRASES = new Set(["yes", "haan", "han", "ji", "jee", "confirm"]);
const CANCEL_PHRASES = new Set(["no", "nahi", "nahin", "cancel"]);

export type ConfirmationIntent = "confirm" | "cancel" | "other";

/** Full-message match after trim + lower + strip trailing .! */
export function classifyConfirmation(message: string): ConfirmationIntent {
  const normalized = message.trim().toLowerCase().replace(/[.!]+$/g, "").trim();
  if (!normalized) return "other";
  if (CONFIRM_PHRASES.has(normalized)) return "confirm";
  if (CANCEL_PHRASES.has(normalized)) return "cancel";
  return "other";
}

export type PendingToolName = "confirm_and_pack" | "book_parcels" | "send_whatsapp" | "add_product";

export async function getPendingAction(
  ctx: Pick<StoreAgentContext, "storeId" | "sessionId">,
): Promise<AgentPendingAction | null> {
  return withTenant(ctx.storeId, (tx) =>
    tx.agentPendingAction.findUnique({ where: { sessionId: ctx.sessionId } }),
  );
}

export async function clearPendingAction(
  ctx: Pick<StoreAgentContext, "storeId" | "sessionId">,
): Promise<void> {
  await withTenant(ctx.storeId, (tx) =>
    tx.agentPendingAction.deleteMany({ where: { sessionId: ctx.sessionId } }),
  );
}

export async function upsertPendingAction(
  ctx: StoreAgentContext,
  input: {
    toolName: PendingToolName;
    arguments: Record<string, unknown>;
    summary: string;
  },
): Promise<void> {
  const expiresAt = new Date(Date.now() + PENDING_TTL_MS);
  await withTenant(ctx.storeId, (tx) =>
    tx.agentPendingAction.upsert({
      where: { sessionId: ctx.sessionId },
      create: {
        tenantId: ctx.storeId,
        sessionId: ctx.sessionId,
        actorPhone: ctx.actorPhone,
        toolName: input.toolName,
        arguments: asJson(input.arguments),
        summary: input.summary,
        expiresAt,
      },
      update: {
        actorPhone: ctx.actorPhone,
        toolName: input.toolName,
        arguments: asJson(input.arguments),
        summary: input.summary,
        expiresAt,
      },
    }),
  );
}

export type CommitPendingResult =
  | { status: "none" }
  | { status: "expired"; summary: string }
  | { status: "cancelled"; summary: string }
  | { status: "committed"; toolName: string; result: unknown; summary: string };

/**
 * Handle an inbound admin message against any pending write action.
 * - confirm → execute, audit, clear
 * - cancel → clear only
 * - other → clear so a later YES cannot hit a stale action
 */
export async function handlePendingOnInbound(
  ctx: StoreAgentContext,
  message: string,
): Promise<CommitPendingResult> {
  const pending = await getPendingAction(ctx);
  if (!pending) return { status: "none" };

  const intent = classifyConfirmation(message);

  if (pending.expiresAt.getTime() < Date.now()) {
    await clearPendingAction(ctx);
    if (intent === "confirm") {
      return { status: "expired", summary: pending.summary };
    }
    // expired + non-confirm: treat like clearing stale state
    if (intent === "cancel") {
      return { status: "cancelled", summary: pending.summary };
    }
    return { status: "none" };
  }

  if (intent === "cancel") {
    await clearPendingAction(ctx);
    return { status: "cancelled", summary: pending.summary };
  }

  if (intent === "other") {
    await clearPendingAction(ctx);
    return { status: "none" };
  }

  // confirm
  const args = pending.arguments as Record<string, unknown>;
  const result = await auditedToolCall(
    ctx,
    `${pending.toolName}:commit`,
    args,
    () => executePending(ctx, pending.toolName as PendingToolName, args),
  );
  await clearPendingAction(ctx);
  return {
    status: "committed",
    toolName: pending.toolName,
    result,
    summary: pending.summary,
  };
}

async function executePending(
  ctx: StoreAgentContext,
  toolName: PendingToolName,
  args: Record<string, unknown>,
): Promise<unknown> {
  switch (toolName) {
    case "confirm_and_pack": {
      const orderNumber = Number(args.orderNumber);
      return packOrder(ctx.storeId, orderNumber);
    }
    case "book_parcels": {
      const orderNumbers = (args.orderNumbers as number[]) ?? [];
      return bookParcelsForStore(ctx.storeId, orderNumbers);
    }
    case "send_whatsapp": {
      const to = String(args.to ?? "");
      const text = String(args.text ?? "");
      await ctx.sendWhatsApp({ to, text });
      return { ok: true, to, sent: true };
    }
    case "add_product": {
      return createProduct(ctx.storeId, {
        name: String(args.name ?? ""),
        priceRupees: Number(args.price),
        stock: Number(args.stock),
        description: args.description == null ? undefined : String(args.description),
      });
    }
    default: {
      const _exhaustive: never = toolName;
      throw new Error(`Unknown pending tool: ${_exhaustive}`);
    }
  }
}
