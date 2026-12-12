import { db } from "@/lib/db";
import type { PostingStreak } from "@prisma/client";
import { getLocalDateInTz } from "./schedule";

/**
 * Posting streak helper (shared by the approval/publish flows and the agent).
 *
 * A streak counts consecutive *calendar days* (in the account's timezone) that
 * the account posted at least once. Posting twice in one day does not advance
 * the streak; missing a day resets it to 1 on the next post.
 *
 * `PostingStreak.lastPostedDate` is a date-only column, so we always work with
 * "yyyy-MM-dd" local-date strings to avoid timezone drift.
 */

/** Parse a "yyyy-MM-dd" string into a UTC-midnight Date for storage/diffing. */
function dateOnly(localDate: string): Date {
  return new Date(`${localDate}T00:00:00.000Z`);
}

/** Whole-day difference between two "yyyy-MM-dd" strings (a - b). */
function dayDiff(a: string, b: string): number {
  const ms = dateOnly(a).getTime() - dateOnly(b).getTime();
  return Math.round(ms / 86_400_000);
}

/** Convert a stored date-only `Date` back into a "yyyy-MM-dd" string. */
function toLocalDateString(d: Date): string {
  return getLocalDateInTz(d, "UTC");
}

/**
 * Record a post for `accountId` and advance its posting streak.
 *
 * @param postedAt  When the post went live (defaults to now).
 * @param timezone  IANA tz used to bucket the post into a calendar day.
 * @returns the updated `PostingStreak`.
 */
export async function recordPostForStreak(
  accountId: string,
  postedAt: Date = new Date(),
  timezone = "UTC"
): Promise<PostingStreak> {
  const today = getLocalDateInTz(postedAt, timezone);
  const existing = await db.postingStreak.findUnique({ where: { accountId } });

  if (!existing) {
    return db.postingStreak.create({
      data: {
        accountId,
        currentStreak: 1,
        longestStreak: 1,
        lastPostedDate: dateOnly(today),
      },
    });
  }

  const last = existing.lastPostedDate
    ? toLocalDateString(existing.lastPostedDate)
    : null;

  // Already counted a post today — leave the streak untouched.
  if (last && dayDiff(today, last) === 0) {
    return existing;
  }

  // Consecutive day extends the streak; any gap (or first-ever post) resets it.
  const isConsecutive = last !== null && dayDiff(today, last) === 1;
  const currentStreak = isConsecutive ? existing.currentStreak + 1 : 1;
  const longestStreak = Math.max(existing.longestStreak, currentStreak);

  return db.postingStreak.update({
    where: { accountId },
    data: {
      currentStreak,
      longestStreak,
      lastPostedDate: dateOnly(today),
    },
  });
}
