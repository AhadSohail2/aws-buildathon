import { logger, task } from "@trigger.dev/sdk";
import { db } from "@/lib/db";
import {
  analyzeAccountBrand,
  analysisErrorMessage,
} from "@/lib/jobs/instagram-analysis";

/**
 * Brand analysis as a durable Trigger.dev task (Feature 6.3 / Task 8).
 *
 * Used for refreshes — both the manual "Refresh Analysis" button (rate-limited
 * to 1/24h) and the agent's 10-day auto-refresh. Unlike the onboarding job it
 * does NOT advance onboarding or overwrite the global BrandProfile; it only
 * refreshes the per-account `AccountBrandAnalysis` (user overrides preserved).
 *
 * When a `refreshJobId` is supplied, the matching `RefreshJob` row is moved
 * through running → complete/failed so the UI can reflect progress.
 */
interface BrandAnalysisPayload {
  accountId: string;
  /** Optional RefreshJob to update with progress/result. */
  refreshJobId?: string;
}

export const brandAnalysisTask = task({
  id: "brand-analysis",
  maxDuration: 300,
  run: async (payload: BrandAnalysisPayload) => {
    const { accountId, refreshJobId } = payload;

    if (refreshJobId) {
      await db.refreshJob
        .update({
          where: { id: refreshJobId },
          data: { status: "running", startedAt: new Date() },
        })
        .catch((e) =>
          logger.warn("brand-analysis: could not mark RefreshJob running", {
            error: (e as Error).message,
          })
        );
    }

    try {
      await analyzeAccountBrand(accountId, { advanceOnboarding: false });

      if (refreshJobId) {
        await db.refreshJob.update({
          where: { id: refreshJobId },
          data: { status: "complete", completedAt: new Date() },
        });
      }

      logger.info("brand-analysis: refreshed", { accountId });
      return { status: "complete" as const };
    } catch (err) {
      const message = analysisErrorMessage(err);
      logger.error("brand-analysis: failed", { accountId, error: message });

      if (refreshJobId) {
        await db.refreshJob
          .update({
            where: { id: refreshJobId },
            data: {
              status: "failed",
              errorMessage: message,
              completedAt: new Date(),
            },
          })
          .catch(() => undefined);
      }

      return { status: "failed" as const, error: message };
    }
  },
});
