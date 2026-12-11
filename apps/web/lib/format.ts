/**
 * Date and number labels. Times are shown in Pakistan time regardless of the
 * server's zone. "now" is passed in so pages stay deterministic and cacheable.
 */

const TZ = "Asia/Karachi";

const dayKey = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

/** "9:41 pm" */
export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true })
    .format(new Date(iso))
    .replace(/\s?([ap])\.?m\.?/i, " $1m")
    .toLowerCase();
}

/** "21:48:12" */
export function formatClock(iso: string, seconds = true): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ, hour: "2-digit", minute: "2-digit", ...(seconds ? { second: "2-digit" } : {}), hour12: false,
  }).format(new Date(iso));
}

/** "Thu 3 Dec" */
export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" })
    .format(new Date(iso))
    .replace(",", "");
}

/** "21 Nov" */
export function formatShortDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short" }).format(new Date(iso));
}

/** "Today", "Yesterday", "Tomorrow" or "Thu 3 Dec". */
export function relativeDay(iso: string, now: string): string {
  const diff = Math.round(
    (Date.parse(dayKey(iso) + "T00:00:00Z") - Date.parse(dayKey(now) + "T00:00:00Z")) / 86_400_000,
  );
  if (diff === 0) return "Today";
  if (diff === -1) return "Yesterday";
  if (diff === 1) return "Tomorrow";
  return formatDay(iso);
}

/** "Today 9:10 am" */
export function formatWhen(iso: string, now: string): string {
  return `${relativeDay(iso, now)} ${formatTime(iso)}`;
}

/** "Tuesday · 1 December" */
export function formatLongDate(iso: string): string {
  const d = new Date(iso);
  const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long" }).format(d);
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "long" }).format(d);
  return `${weekday} · ${date}`;
}

/** "Good evening" for the given time. */
export function greeting(iso: string): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(new Date(iso)));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** Minutes between two ISO times, for "Synced 2 min ago". */
export function minutesAgo(iso: string, now: string): string {
  const m = Math.max(0, Math.round((Date.parse(now) - Date.parse(iso)) / 60_000));
  return m < 1 ? "just now" : `${m} min ago`;
}

export const formatCount = (n: number) => n.toLocaleString("en-US");

export const formatKg = (kg: number) => `${kg.toFixed(1)} kg`;

/** Sum of order lines plus delivery, in paisa. */
export function orderTotal(o: { lines: Array<{ qty: number; unitPrice: number }>; deliveryFee: number }): number {
  return o.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0) + o.deliveryFee;
}

export function orderSubtotal(o: { lines: Array<{ qty: number; unitPrice: number }> }): number {
  return o.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
}

/** "Wed 2 Dec 2026, 8:28 pm" */
export function formatDateTime(iso: string): string {
  const year = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric" }).format(new Date(iso));
  return `${formatDay(iso)} ${year}, ${formatTime(iso)}`;
}
