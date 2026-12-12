import { logger, schedules } from "@trigger.dev/sdk";
import { createDraftsForNewProducts } from "@/lib/products/auto-drafts";

/**
 * New-product watcher.
 *
 * Every 10 minutes, for each user with Instagram connected, reads that user's
 * owned Karobar store catalogue (shared DB, active products with photos) and
 * creates a DRAFT Instagram post (Gemini caption + branded template image)
 * for every product that has no post yet. Drafts are never published
 * automatically; the seller reviews them in the app or via WhatsApp.
 */
export const productDraftsTask = schedules.task({
  id: "product-drafts",
  // window "0m": run exactly on the cron time (no spread-out delay).
  cron: { pattern: "*/10 * * * *", window: "0m" },
  maxDuration: 600,
  // One run at a time so two runs can't draft the same product twice.
  queue: { concurrencyLimit: 1 },
  run: async () => {
    const summary = await createDraftsForNewProducts();
    const created = summary.results.filter((r) => r.ok).length;
    const failed = summary.results.filter((r) => !r.ok);

    logger.info("product-drafts: finished", {
      products: summary.products,
      users: summary.users,
      created,
      failed: failed.length,
    });
    for (const f of failed) {
      logger.warn("product-drafts: draft failed", { productId: f.productId, error: f.error });
    }
    return { products: summary.products, created, failed: failed.length };
  },
});
