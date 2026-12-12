import { db } from "@/lib/db";
import { listProducts } from "./source";
import { createProductPost } from "./create-post";

/**
 * "No seller effort" product posting: find store products that have no post
 * yet and create a DRAFT Instagram post for each (run on a cron, see
 * trigger/product-drafts.ts).
 *
 * A product counts as already handled for a user when any of their posts has
 * imagePrompt "product:<id>" and is not FAILED/DELETED, so re-runs never
 * duplicate drafts and failed attempts are retried on the next run.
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
  const products = await listProducts();
  if (products.length === 0) return { products: 0, users: 0, results: [] };

  // Every user with a connected Instagram account gets drafts for the store.
  const accounts = await db.connectedAccount.findMany({
    where: { platform: "INSTAGRAM", isConnected: true },
    select: { userId: true },
    distinct: ["userId"],
  });

  const results: ProductDraftResult[] = [];

  for (const { userId } of accounts) {
    const existing = await db.generatedPost.findMany({
      where: {
        userId,
        imagePrompt: { in: products.map((p) => `product:${p.id}`) },
        status: { notIn: ["FAILED", "DELETED"] },
      },
      select: { imagePrompt: true },
    });
    const done = new Set(existing.map((p) => p.imagePrompt));
    const fresh = products
      .filter((p) => !done.has(`product:${p.id}`))
      .slice(0, MAX_PER_USER_PER_RUN);

    // Sequential: each draft makes a Gemini call; avoid rate-limit bursts.
    for (const product of fresh) {
      try {
        const post = await createProductPost(userId, product.id);
        results.push({ userId, productId: product.id, ok: true, postId: post.id });
      } catch (e) {
        results.push({ userId, productId: product.id, ok: false, error: (e as Error).message });
      }
    }
  }

  return { products: products.length, users: accounts.length, results };
}
