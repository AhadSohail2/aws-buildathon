/**
 * Content-plan posting-day helpers.
 *
 * Posting days are stored on `AccountSchedule.dayOfWeek` as integers using the
 * JS `Date.getDay()` convention (0 = Sunday … 6 = Saturday), set during
 * onboarding (see `src/app/api/onboarding/schedule/route.ts`). These helpers
 * translate that schedule into the concrete calendar dates the planner and the
 * plan-generation endpoint operate on.
 *
 * All dates are treated as pure calendar dates in UTC to avoid the off-by-one
 * day drift you get from mixing local `getDay()` with `toISOString()`.
 */

/** Minimal posting-schedule shape (compatible with Prisma's AccountSchedule). */
export interface PostingScheduleDay {
  dayOfWeek: number;
  isActive: boolean;
}

/** Coerce a Date or "YYYY-MM-DD" string to a UTC-midnight Date (date only). */
function toUtcDate(value: Date | string): Date {
  if (typeof value === "string") {
    // "YYYY-MM-DD" parses as UTC midnight; keep only the date part otherwise.
    const [y, m, d] = value.slice(0, 10).split("-").map(Number);
    return new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  }
  return new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate())
  );
}

/** Format a Date as a UTC "YYYY-MM-DD" calendar-date string. */
export function toDateKey(value: Date | string): string {
  return toUtcDate(value).toISOString().slice(0, 10);
}

/** The set of active weekday indexes (0=Sun..6=Sat) for a schedule. */
export function getActivePostingDays(
  schedule: PostingScheduleDay[]
): Set<number> {
  return new Set(schedule.filter((s) => s.isActive).map((s) => s.dayOfWeek));
}

/** True when the given date falls on an active posting weekday. */
export function isPostingDay(
  date: Date | string,
  schedule: PostingScheduleDay[]
): boolean {
  return getActivePostingDays(schedule).has(toUtcDate(date).getUTCDay());
}

/**
 * Every "YYYY-MM-DD" date in [start, end] (inclusive) that falls on an active
 * posting weekday. Returns an empty array if the schedule has no active days
 * or the range is inverted.
 */
export function getScheduledDatesInRange(
  start: Date | string,
  end: Date | string,
  schedule: PostingScheduleDay[]
): string[] {
  const activeDays = getActivePostingDays(schedule);
  if (activeDays.size === 0) return [];

  const current = toUtcDate(start);
  const last = toUtcDate(end);
  const dates: string[] = [];

  while (current.getTime() <= last.getTime()) {
    if (activeDays.has(current.getUTCDay())) {
      dates.push(current.toISOString().slice(0, 10));
    }
    current.setUTCDate(current.getUTCDate() + 1);
  }

  return dates;
}
