import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runJobs } from "@/lib/jobs/run";

export const runtime = "nodejs";
// Vercel ends the function after this many seconds; runJobs stops ~15 s earlier.
export const maxDuration = 60;

function matches(given: string | null, secret: string | undefined): boolean {
  if (!given || !secret) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Background jobs without an always-on worker.
 * - `Authorization: Bearer <CRON_SECRET>` (an outside cron, every ~2 minutes):
 *   queued jobs plus maintenance, the confirmation sweep and the evening summary.
 * - `x-internal-secret: <INTERNAL_API_SECRET>` (our apps, right after queuing
 *   a job): queued jobs only.
 */
async function handle(request: Request) {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
  const isCron = matches(bearer, process.env.CRON_SECRET);
  const isApp = matches(request.headers.get("x-internal-secret"), process.env.INTERNAL_API_SECRET);
  if (!isCron && !isApp) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const report = await runJobs({ periodic: isCron, budgetMs: (maxDuration - 15) * 1000 });
  return NextResponse.json(report, { status: report.ok ? 200 : 500, headers: { "cache-control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
