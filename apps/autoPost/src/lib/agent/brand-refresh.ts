import { tasks } from "@trigger.dev/sdk";
import { db } from "@/lib/db";
// Type-only import: erased at build time so the trigger module is not bundled
// into Next.js. We trigger it by id via `tasks.trigger`.
import type { brandAnalysisTask } from "../../../trigger/brand-analysis";

/**
 * Helpers for kicking off brand-analysis refreshes (Feature 6.3 / Task 8):
 *  - manual refresh from the Brand Intelligence Center (rate-limited 1/24h);
 *  - the agent's 10-day staleness auto-refresh.
 */

/** Manual refresh cooldown: at most one per account per 24h. */
export const REFRESH_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** Brand analysis older than this is considered stale (agent auto-refresh). */
export const BRAND_ANALYSIS_STALE_DAYS = 10;

export interface RateLimitState {
  limited: boolean;
  /** Most recent analysis/refresh time that triggered the limit. */
  lastAt?: Date;
  /** When another manual refresh becomes allowed. */
  retryAt?: Date;
}

/**
 * Whether a manual refresh is currently rate-limited for an account. Considers
 * both the last completed analysis and any refresh started within the cooldown.
 */
export async function getRefreshRateLimit(
  accountId: string
): Promise<RateLimitState> {
  const now = Date.now();

  const analysis = await db.accountBrandAnalysis.findUnique({
    where: { accountId },
    select: { lastAnalyzedAt: true },
  });
  if (
    analysis?.lastAnalyzedAt &&
    now - analysis.lastAnalyzedAt.getTime() < REFRESH_COOLDOWN_MS
  ) {
    return {
      limited: true,
      lastAt: analysis.lastAnalyzedAt,
      retryAt: new Date(analysis.lastAnalyzedAt.getTime() + REFRESH_COOLDOWN_MS),
    };
  }

  const recent = await db.refreshJob.findFirst({
    where: {
      accountId,
      startedAt: { gte: new Date(now - REFRESH_COOLDOWN_MS) },
    },
    orderBy: { startedAt: "desc" },
    select: { startedAt: true, status: true },
  });
  if (recent?.startedAt) {
    return {
      limited: true,
      lastAt: recent.startedAt,
      retryAt: new Date(recent.startedAt.getTime() + REFRESH_COOLDOWN_MS),
    };
  }

  return { limited: false };
}

export interface TriggerRefreshResult {
  triggered: boolean;
  refreshJobId?: string;
  error?: string;
}

/**
 * Create a `RefreshJob` and enqueue the brand-analysis Trigger.dev task.
 * Does NOT enforce rate limiting — callers (the manual API route) decide that;
 * the agent calls this directly for stale accounts.
 */
export async function triggerBrandAnalysisRefresh(
  accountId: string
): Promise<TriggerRefreshResult> {
  const job = await db.refreshJob.create({
    data: { accountId, status: "pending", startedAt: new Date() },
  });

  try {
    await tasks.trigger<typeof brandAnalysisTask>("brand-analysis", {
      accountId,
      refreshJobId: job.id,
    });
    return { triggered: true, refreshJobId: job.id };
  } catch (e) {
    const error = (e as Error).message;
    await db.refreshJob
      .update({
        where: { id: job.id },
        data: { status: "failed", errorMessage: error, completedAt: new Date() },
      })
      .catch(() => undefined);
    return { triggered: false, error };
  }
}
