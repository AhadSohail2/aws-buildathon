import { logger, schedules } from "@trigger.dev/sdk";
import { runPublishDue } from "@/lib/agent/publish-due";

/**
 * Scheduled auto-publish sweep.
 *
 * Runs every minute, so a scheduled post goes out within a minute of its
 * time. Publishes every APPROVED post whose `scheduledFor` has arrived (the
 * in-app approval/schedule flow marks posts APPROVED + scheduled rather than
 * publishing immediately). Publishing moves a post out of APPROVED, and the
 * queue allows one run at a time, so a slow run can't overlap the next one
 * and double-post.
 */
export const publishDueTask = schedules.task({
  id: "publish-due",
  // window "0m": run exactly on the cron time (no spread-out delay).
  cron: { pattern: "* * * * *", window: "0m" },
  queue: { concurrencyLimit: 1 },
  // A run may publish several posts (image upload + platform API per post).
  maxDuration: 600,
  run: async () => {
    // Use the real current time, not payload.timestamp: in testing the cron
    // timestamp lagged a tick behind, which delayed posts by an extra minute.
    const now = new Date();
    logger.info("publish-due: starting", { at: now.toISOString() });

    const summary = await runPublishDue(now);

    logger.info("publish-due: finished", {
      due: summary.due,
      published: summary.published,
      failed: summary.failed,
    });

    return summary;
  },
});
