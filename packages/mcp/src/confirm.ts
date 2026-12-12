import { withTenant, type AgentPendingAction, type Prisma } from "@crackastore/db";
import {
  adjustCatalogStock,
  archiveCatalogProduct,
  bookParcelsForStore,
  cancelOrder,
  createManualOrder,
  createProduct,
  packOrder,
  unpackOrder,
  updateCatalogProduct,
  updateOrderDetails,
} from "@crackastore/store";
import type { StoreAgentContext } from "./context";
import { auditedToolCall } from "./audit";
import { publishInstagramPost, rejectInstagramPost } from "./social/client";
import { resolveStoreOwnerUserId } from "./social/owner";

const asJson = (value: Record<string, unknown>): Prisma.InputJsonValue =>
  value as Prisma.InputJsonValue;

export const PENDING_TTL_MS = 10 * 60 * 1000;

const CONFIRM_PHRASES = new Set([
  "yes",
  "haan",
  "han",
  "ji",
  "jee",
  "confirm",
  "approve",
]);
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

export type PendingToolName =
  | "confirm_and_pack"
  | "book_parcels"
  | "send_whatsapp"
  | "add_product"
  | "update_product"
  | "archive_product"
  | "update_stock"
  | "create_order"
  | "update_order_status"
  | "update_order_details"
  | "cancel_order"
  /** Committed after generate_instagram_post; not a model-callable tool. */
  | "publish_instagram_post";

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
    if (intent === "cancel") {
      return { status: "cancelled", summary: pending.summary };
    }
    return { status: "none" };
  }

  if (intent === "cancel") {
    if (pending.toolName === "publish_instagram_post") {
      await rejectPendingInstagramPost(ctx, pending.arguments as Record<string, unknown>);
    }
    await clearPendingAction(ctx);
    return { status: "cancelled", summary: pending.summary };
  }

  if (intent === "other") {
    await clearPendingAction(ctx);
    return { status: "none" };
  }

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
    case "update_product": {
      return updateCatalogProduct(ctx.storeId, String(args.sku ?? ""), {
        name: args.name !== undefined ? String(args.name) : undefined,
        price: args.pricePaisa !== undefined ? Number(args.pricePaisa) : undefined,
        description: args.description !== undefined ? String(args.description) : undefined,
        lowStockAt: args.lowStockAt !== undefined ? Number(args.lowStockAt) : undefined,
        status:
          args.status === "active" || args.status === "draft"
            ? (args.status as "active" | "draft")
            : undefined,
      });
    }
    case "archive_product": {
      return archiveCatalogProduct(ctx.storeId, String(args.sku ?? ""));
    }
    case "update_stock": {
      return adjustCatalogStock(ctx.storeId, {
        sku: String(args.sku ?? ""),
        mode: args.mode as "add" | "remove" | "set",
        qty: Number(args.qty),
        reason: args.reason as "received" | "correction" | "damaged" | "returned",
        note: args.note ? String(args.note) : undefined,
        actor: args.actor ? String(args.actor) : null,
      });
    }
    case "create_order": {
      return createManualOrder(ctx.storeId, {
        phone: String(args.phone ?? ""),
        name: String(args.name ?? ""),
        city: String(args.city ?? ""),
        address: String(args.address ?? ""),
        notes: args.notes ? String(args.notes) : null,
        source: args.source === "manual" ? "manual" : "whatsapp",
        items: (args.items as Array<{ product: string; qty: number; variant?: string }>) ?? [],
      });
    }
    case "update_order_status": {
      const orderNumber = Number(args.orderNumber);
      const to = String(args.to);
      if (to === "packed") return packOrder(ctx.storeId, orderNumber);
      if (to === "booked") return bookParcelsForStore(ctx.storeId, [orderNumber]);
      if (to === "to_confirm") return unpackOrder(ctx.storeId, orderNumber);
      throw new Error(`Unsupported status target: ${to}`);
    }
    case "update_order_details": {
      return updateOrderDetails(ctx.storeId, Number(args.orderNumber), {
        name: args.name !== undefined ? String(args.name) : undefined,
        phone: args.phone !== undefined ? String(args.phone) : undefined,
        address: args.address !== undefined ? String(args.address) : undefined,
        city: args.city !== undefined ? String(args.city) : undefined,
        notes: args.notes !== undefined ? String(args.notes) : undefined,
      });
    }
    case "cancel_order": {
      return cancelOrder(ctx.storeId, Number(args.orderNumber), String(args.reason ?? ""));
    }
    case "publish_instagram_post": {
      const postId = String(args.postId ?? "");
      const userId =
        typeof args.userId === "string" && args.userId.trim()
          ? args.userId.trim()
          : await resolveStoreOwnerUserId(ctx.storeId);
      if (!userId || !postId) {
        return { ok: false, error: "Missing Instagram post to publish." };
      }
      const res = await publishInstagramPost(userId, postId);
      if (!res.ok || !res.data.ok) {
        return {
          ok: false,
          error: res.data.error || "Instagram upload failed.",
          post: res.data.post ?? null,
        };
      }
      return {
        ok: true,
        platformPostId: res.data.platformPostId,
        post: res.data.post,
      };
    }
    default: {
      const _exhaustive: never = toolName;
      throw new Error(`Unknown pending tool: ${_exhaustive}`);
    }
  }
}

async function rejectPendingInstagramPost(
  ctx: StoreAgentContext,
  args: Record<string, unknown>,
): Promise<void> {
  const postId = String(args.postId ?? "");
  if (!postId) return;
  const userId =
    typeof args.userId === "string" && args.userId.trim()
      ? args.userId.trim()
      : await resolveStoreOwnerUserId(ctx.storeId);
  if (!userId) return;
  try {
    await rejectInstagramPost(userId, postId);
  } catch (e) {
    console.error(
      "[confirm] reject Instagram post failed:",
      (e as Error).message,
    );
  }
}
