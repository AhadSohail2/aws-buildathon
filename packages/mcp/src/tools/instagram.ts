import type { StoreAgentContext } from "../context";
import { auditedToolCall } from "../audit";
import { upsertPendingAction } from "../confirm";
import {
  createInstagramProductDraft,
  createInstagramTopicDraft,
  fetchInstagramConnection,
} from "../social/client";
import { resolveStoreOwnerUserId } from "../social/owner";
import { resolveStoreProductForPost } from "../social/products";
import type { checkInstagramConnectionSchema, generateInstagramPostSchema } from "./schemas";
import type { z } from "zod";

const NOT_LINKED = "Instagram is not linked. Connect it in Social Sync, then ask again.";

async function requireOwnerUserId(storeId: string): Promise<
  { ok: true; userId: string } | { ok: false; error: string }
> {
  const userId = await resolveStoreOwnerUserId(storeId);
  if (!userId) {
    return { ok: false, error: NOT_LINKED };
  }
  return { ok: true, userId };
}

function connectionErrorMessage(
  reason: "not_linked" | "token_expired" | "disconnected",
): string {
  if (reason === "token_expired") {
    return "Instagram token expired. Reconnect it in Social Sync, then ask again.";
  }
  return NOT_LINKED;
}

export async function runCheckInstagramConnection(ctx: StoreAgentContext) {
  return auditedToolCall(ctx, "check_instagram_connection", {}, async () => {
    const owner = await requireOwnerUserId(ctx.storeId);
    if (!owner.ok) {
      return { ok: false, connected: false, error: owner.error };
    }

    const res = await fetchInstagramConnection(owner.userId);
    if (!res.ok && res.data.error) {
      return { ok: false, connected: false, error: res.data.error };
    }

    if (!res.data.connected) {
      return {
        ok: false,
        connected: false,
        reason: res.data.reason,
        error: connectionErrorMessage(res.data.reason),
      };
    }

    return {
      ok: true,
      connected: true,
      username: res.data.username,
    };
  });
}

export async function runGenerateInstagramPost(
  ctx: StoreAgentContext,
  args: z.infer<typeof generateInstagramPostSchema>,
) {
  return auditedToolCall(ctx, "generate_instagram_post", args, async () => {
    const owner = await requireOwnerUserId(ctx.storeId);
    if (!owner.ok) {
      return { ok: false, error: owner.error };
    }

    const connection = await fetchInstagramConnection(owner.userId);
    if (!connection.ok && connection.data.error) {
      return { ok: false, error: connection.data.error };
    }
    if (!connection.data.connected) {
      return {
        ok: false,
        error: connectionErrorMessage(connection.data.reason),
      };
    }

    const productName = args.productName?.trim();
    let draft: {
      postId?: string;
      imageUrl?: string | null;
      caption?: string | null;
      title?: string | null;
      hashtags?: string[];
      error?: string;
      ok?: boolean;
    };
    let productLabel: string;

    if (productName) {
      const resolved = await resolveStoreProductForPost(ctx.storeId, productName);
      if (resolved.status === "not_found") {
        return {
          ok: false,
          error: `No product matched “${productName}”. Name the product again.`,
        };
      }
      if (resolved.status === "ambiguous") {
        return {
          ok: false,
          status: "ambiguous",
          matches: resolved.names,
          error: `Several products matched. Which one? ${resolved.names.join(", ")}`,
        };
      }
      if (resolved.status === "no_image") {
        return {
          ok: false,
          error: `${resolved.productName} has no photo. Add a photo in the admin, then ask again.`,
        };
      }

      productLabel = resolved.product.name;
      const res = await createInstagramProductDraft(owner.userId, resolved.product);
      draft = res.data;
      if (!res.ok || !draft.postId || !draft.imageUrl) {
        return {
          ok: false,
          error: draft.error || "I could not make the post. Nothing was uploaded.",
        };
      }
    } else {
      productLabel = "Instagram";
      const res = await createInstagramTopicDraft(owner.userId);
      draft = res.data;
      if (!res.ok || !draft.postId || !draft.imageUrl) {
        return {
          ok: false,
          error: draft.error || "I could not make the post. Nothing was uploaded.",
        };
      }
      if (draft.title?.trim()) {
        productLabel = draft.title.trim();
      }
    }

    const caption = (draft.caption ?? "").trim();
    const hashtagLine = Array.isArray(draft.hashtags)
      ? draft.hashtags
          .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
          .map((t) => (t.startsWith("#") ? t : `#${t}`))
          .join(" ")
      : "";
    const captionBlock = [caption, hashtagLine].filter(Boolean).join("\n\n");

    const summary = [
      `Publish Instagram post: ${productLabel}`,
      captionBlock ? `Caption:\n${captionBlock}` : null,
      "Reply YES to upload to Instagram.",
    ]
      .filter(Boolean)
      .join("\n");

    await upsertPendingAction(ctx, {
      toolName: "publish_instagram_post",
      arguments: { postId: draft.postId, userId: owner.userId },
      summary,
    });

    return {
      status: "confirmation_required" as const,
      summary,
      postId: draft.postId,
      imageUrl: draft.imageUrl,
      caption: captionBlock || caption,
      title: productLabel,
    };
  });
}
