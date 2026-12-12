import "server-only";

import { timingSafeEqual } from "node:crypto";

/** Calls between our own apps carry INTERNAL_API_SECRET in x-internal-secret. */
export function hasInternalSecret(req: Request): boolean {
  const secret = process.env.INTERNAL_API_SECRET;
  const given = req.headers.get("x-internal-secret") ?? "";
  if (!secret || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Ask the WhatsApp app to run queued background jobs now (where no always-on
 * worker runs, i.e. RUN_JOBS_INLINE=1 on Vercel). Await it inside `after()`;
 * the 2-minute cron picks the jobs up anyway if this fails.
 */
export async function runQueuedJobs(): Promise<void> {
  if (process.env.RUN_JOBS_INLINE !== "1") return;
  const base = (process.env.WHATSAPP_APP_URL ?? "").trim().replace(/\/+$/, "");
  if (!base) return;
  try {
    await fetch(`${base}/api/cron/jobs`, {
      method: "POST",
      headers: { "x-internal-secret": process.env.INTERNAL_API_SECRET ?? "" },
      signal: AbortSignal.timeout(55_000),
    });
  } catch (error) {
    console.error(`[jobs] run request failed: ${error instanceof Error ? error.message : error}`);
  }
}
