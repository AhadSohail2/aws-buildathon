/**
 * Setup notes saved on domains.provisionError. A note starting with WAITING is
 * not a failure: Vercel has not seen the DNS verification record yet, and the
 * next check (Settings page, cron) usually completes it.
 */
export const WAITING = "Waiting: ";

export const isWaitingNote = (note: string | null | undefined) => Boolean(note?.startsWith(WAITING));
