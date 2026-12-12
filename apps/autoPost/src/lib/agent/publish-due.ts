import { db } from "@/lib/db";
import { publishGeneratedPost } from "./publish-post";

/**
 * Auto-publish sweep for scheduled posts (in-app approval flow).
 *
 * When a user approves a post in the app we only mark it APPROVED and stamp a
 * `scheduledFor`; nothing is published synchronously. This sweep — run on a
 * cron (see trigger/publish-due.ts) — finds every APPROVED post whose
 * `scheduledFor` has arrived and publishes it, so the user is never asked
 * again.
 *
 * Idempotent by construction: `publishGeneratedPost` moves the post to
 * UPLOADED/FAILED, so a post is only ever picked up once while it is APPROVED.
 */

export interface PublishDueResult {
  postId: string;
  ok: boolean;
  error?: string;
}

export interface PublishDueSummary {
  due: number;
  published: number;
  failed: number;
  results: PublishDueResult[];
}

/** Pick a timezone to bucket the streak day (account's active schedule, else UTC). */
function resolveTimezone(
  schedules: { timezone: string | null; isActive: boolean }[]
): string {
  const active = schedules.find((s) => s.isActive && s.timezone);
  return active?.timezone ?? schedules.find((s) => s.timezone)?.timezone ?? "UTC";
}

export async function runPublishDue(
  now: Date = new Date()
): Promise<PublishDueSummary> {
  const duePosts = await db.generatedPost.findMany({
    where: {
      status: "APPROVED",
      scheduledFor: { lte: now },
    },
    select: {
      id: true,
      account: {
        select: {
          schedules: { select: { timezone: true, isActive: true } },
        },
      },
    },
    orderBy: { scheduledFor: "asc" },
  });

  const results: PublishDueResult[] = [];

  // Sequential on purpose: keeps platform rate-limit pressure low and a single
  // post failing never aborts the rest of the sweep.
  for (const post of duePosts) {
    try {
      const timezone = resolveTimezone(post.account.schedules);
      const outcome = await publishGeneratedPost(post.id, { timezone });
      results.push(
        outcome.ok
          ? { postId: post.id, ok: true }
          : { postId: post.id, ok: false, error: outcome.error }
      );
    } catch (e) {
      results.push({ postId: post.id, ok: false, error: (e as Error).message });
    }
  }

  const published = results.filter((r) => r.ok).length;
  return {
    due: duePosts.length,
    published,
    failed: results.length - published,
    results,
  };
}
