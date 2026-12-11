/** Start of today in Pakistan time (UTC+5). */
export function startOfToday(now = Date.now()): Date {
  const pk = new Date(now + 5 * 3600_000);
  pk.setUTCHours(0, 0, 0, 0);
  return new Date(pk.getTime() - 5 * 3600_000);
}

export const iso = (d: Date | null | undefined) => (d ? d.toISOString() : undefined);
