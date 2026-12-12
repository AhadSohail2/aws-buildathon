import { formatInTimeZone } from "date-fns-tz";
import type { AccountSchedule } from "@prisma/client";

/**
 * Schedule layer (Task 5 / Feature 4.2).
 *
 * Timezone-aware miss-detection helpers used by the hourly agent cron, plus the
 * shared validation primitives reused by `PUT /api/schedules`.
 *
 * Schedule rows (`AccountSchedule`) are stored one-per-day using the JS
 * `Date.getDay()` convention (0 = Sunday … 6 = Saturday). Each row carries its
 * own `scheduledTime` ("HH:MM") and `timezone` (IANA); all rows for an account
 * share the same timezone in practice.
 */

/** "HH:MM" 24-hour, zero-padded. */
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Default check time when no preferred time is set (end of day). */
export const DEFAULT_CHECK_TIME = "23:59";

/** True if `tz` is a valid IANA timezone identifier. */
export function isValidTimezone(tz: unknown): tz is string {
  if (!tz || typeof tz !== "string") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Day-of-week for `now` in `tz`, using the JS `Date.getDay()` convention
 * (0 = Sunday … 6 = Saturday) so it matches `AccountSchedule.dayOfWeek`.
 */
export function getDayOfWeekInTz(now: Date, tz: string): number {
  // date-fns "i" => ISO weekday 1 = Monday … 7 = Sunday.
  const iso = Number(formatInTimeZone(now, tz, "i"));
  return iso % 7; // 7 (Sun) -> 0, 1 (Mon) -> 1, … 6 (Sat) -> 6
}

/** Local wall-clock time as "HH:mm" for `now` in `tz`. */
export function getLocalTimeInTz(now: Date, tz: string): string {
  return formatInTimeZone(now, tz, "HH:mm");
}

/** Local calendar date as "yyyy-MM-dd" for `now` in `tz`. */
export function getLocalDateInTz(now: Date, tz: string): string {
  return formatInTimeZone(now, tz, "yyyy-MM-dd");
}

export type ScheduleSkipReason =
  | "NO_SCHEDULE"
  | "NOT_SCHEDULED_DAY"
  | "NOT_YET_CHECK_TIME";

interface ScheduleContext {
  /** Effective timezone used for the evaluation. */
  timezone: string;
  /** Local date "yyyy-MM-dd" — used for duplicate-run / streak keys. */
  localDate: string;
  /** Local time "HH:mm" at evaluation. */
  localTime: string;
}

export interface ScheduleProceed extends ScheduleContext {
  proceed: true;
  /** Today's matched, active schedule row. */
  schedule: AccountSchedule;
  /** The effective check time ("HH:MM"). */
  checkTime: string;
}

export interface ScheduleSkip extends ScheduleContext {
  proceed: false;
  skipReason: ScheduleSkipReason;
}

export type ScheduleDecision = ScheduleProceed | ScheduleSkip;

/**
 * Decide whether the agent should act on an account right now (Feature 4.2).
 *
 * Pass all of an account's schedule rows; only `isActive` rows are considered.
 * Returns either `{ proceed: true, ... }` to continue to post detection, or
 * `{ proceed: false, skipReason }` for the agent to log and exit cleanly.
 */
export function evaluateSchedule(
  schedules: AccountSchedule[],
  now: Date = new Date()
): ScheduleDecision {
  const active = schedules.filter((s) => s.isActive);
  const tz =
    active.find((s) => isValidTimezone(s.timezone))?.timezone ?? "UTC";

  const localDate = getLocalDateInTz(now, tz);
  const localTime = getLocalTimeInTz(now, tz);
  const ctx: ScheduleContext = { timezone: tz, localDate, localTime };

  if (active.length === 0) {
    return { proceed: false, skipReason: "NO_SCHEDULE", ...ctx };
  }

  const today = getDayOfWeekInTz(now, tz);
  const todaysSchedule = active.find((s) => s.dayOfWeek === today);
  if (!todaysSchedule) {
    return { proceed: false, skipReason: "NOT_SCHEDULED_DAY", ...ctx };
  }

  const checkTime = TIME_RE.test(todaysSchedule.scheduledTime)
    ? todaysSchedule.scheduledTime
    : DEFAULT_CHECK_TIME;

  // Zero-padded 24h "HH:mm" strings compare correctly lexicographically.
  if (localTime < checkTime) {
    return { proceed: false, skipReason: "NOT_YET_CHECK_TIME", ...ctx };
  }

  return { proceed: true, schedule: todaysSchedule, checkTime, ...ctx };
}
