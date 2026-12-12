import { logger, schedules } from "@trigger.dev/sdk";
import { runDailyCheck } from "@/lib/agent/daily-check";

/**
 * Miss Detection Agent cron (Feature 8.1).
 *
 * Runs every hour on the hour. Each run evaluates every active connected
 * account through the full check sequence (schedule → time → dedupe →
 * detection → generate → route). All per-account work is timezone-aware, so
 * one hourly cron correctly serves users in every timezone.
 */
export const dailyCheckTask = schedules.task({
  id: "daily-check",
  // window "0m": run exactly on the cron time (no spread-out delay).
  cron: { pattern: "0 * * * *", window: "0m" },
  // A run touches every account (fetch + AI generation + publish); give it room.
  maxDuration: 600,
  run: async (payload) => {
    const now = payload.timestamp ?? new Date();
    logger.info("daily-check: starting", { at: now.toISOString() });

    const summary = await runDailyCheck(now);

    const byAction = summary.results.reduce<Record<string, number>>((acc, r) => {
      const key = r.skipReason ? `${r.actionTaken}:${r.skipReason}` : r.actionTaken;
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {});

    logger.info("daily-check: finished", {
      checked: summary.checked,
      byAction,
    });

    return summary;
  },
});
