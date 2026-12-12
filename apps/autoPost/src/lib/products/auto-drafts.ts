import { db } from "@/lib/db";
import { notifyAdminInstagramDraft } from "@/lib/whatsapp/notify-draft";
import { createProductPost } from "./create-post";
import { listProductsForOwner } from "./store-catalog";

/**
 * "No seller effort" product posting: for each user with Instagram connected,
 * load that user's owned store catalogue from the shared Karobar database and
 * create a DRAFT Instagram post for products that have no post yet (cron:
 * trigger/product-drafts.ts).
 *
 * A product counts as already handled for a user when any of their posts has
 * imagePrompt "product:<id>" and is not FAILED/DELETED, so re-runs never
 * duplicate drafts and failed attempts are retried on the next run.
 *
 * Products without a photo are skipped by listProductsForOwner.
 */

/** Drafts created per user per run: keeps AI usage and the drafts list calm. */
const MAX_PER_USER_PER_RUN = 3;

export interface ProductDraftResult {
  userId: string;
  productId: string;
  ok: boolean;
  postId?: string;
  error?: string;
}

export async function createDraftsForNewProducts(): Promise<{
  products: number;
  users: number;
  results: ProductDraftResult[];
}> {
  const accounts = await db.connectedAccount.findMany({
    where: { platform: "INSTAGRAM", isConnected: true },
    select: { userId: true },
    distinct: ["userId"],
  });

  const results: ProductDraftResult[] = [];
  let productCount = 0;

  for (const { userId } of accounts) {
    let products;
    try {
      products = await listProductsForOwner(userId);
    } catch (e) {
      results.push({
        userId,
        productId: "",
        ok: false,
        error: `Store catalogue: ${(e as Error).message}`,
      });
      continue;
    }

    productCount += products.length;
    if (products.length === 0) continue;

    const existing = await db.generatedPost.findMany({
      where: {
        userId,
        imagePrompt: { in: products.map((p) => `product:${p.id}`) },
        status: { notIn: ["FAILED", "DELETED"] },
      },
      select: { imagePrompt: true },
    });
    const done = new Set(
      existing
        .map((row: { imagePrompt: string | null }) => row.imagePrompt)
        .filter((v: string | null): v is string => typeof v === "string"),
    );
    const fresh = products
      .filter((p) => !done.has(`product:${p.id}`))
      .slice(0, MAX_PER_USER_PER_RUN);

    // Sequential: each draft makes a Gemini call; avoid rate-limit bursts.
    for (const product of fresh) {
      try {
        const post = await createProductPost(userId, product);
        results.push({ userId, productId: product.id, ok: true, postId: post.id });

        if (post.imageUrl) {
          try {
            await notifyAdminInstagramDraft({
              userId,
              postId: post.id,
              imageUrl: post.imageUrl,
              caption: post.caption,
              hashtags: post.hashtags,
              title: post.title ?? product.name,
            });
          } catch (notifyErr) {
            console.error(
              "[auto-drafts] WhatsApp notify failed:",
              (notifyErr as Error).message,
            );
          }
        }
      } catch (e) {
        results.push({
          userId,
          productId: product.id,
          ok: false,
          error: (e as Error).message,
        });
      }
    }
  }

  return { products: productCount, users: accounts.length, results };
}
