/**
 * Local-time calendar-date helpers for the planner grid.
 *
 * The calendar renders local week columns, while plan items carry plain
 * "YYYY-MM-DD" calendar dates. We key everything off the browser's local date
 * parts (never toISOString, which would shift the day in non-UTC zones) so the
 * columns, "today" highlight, and item matching all agree.
 */

/** "YYYY-MM-DD" from a Date's local parts. */
export function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Monday-anchored start of the week containing `d`. */
export function startOfWeek(d: Date): Date {
  const date = new Date(d);
  const offset = (date.getDay() + 6) % 7; // Mon = 0
  date.setDate(date.getDate() - offset);
  date.setHours(0, 0, 0, 0);
  return date;
}

/** The seven Date objects (Mon..Sun) of the week containing `anchor`. */
export function weekDays(anchor: Date): Date[] {
  const start = startOfWeek(anchor);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

export function addDays(d: Date, n: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + n);
  return next;
}

export function todayKey(): string {
  return dateKey(new Date());
}
