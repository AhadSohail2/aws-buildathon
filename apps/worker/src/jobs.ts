/**
 * The worker's jobs, runnable without an always-on process.
 *
 * On Vercel (no long-running worker) the WhatsApp app calls these:
 * - `drainQueues` right after it queues a job, and from /api/cron/jobs, takes
 *   queued WhatsApp-agent and order-confirmation jobs and runs them. pg-boss's
 *   `groupConcurrency` keeps one job per chat / confirmation running at a time,
 *   across parallel calls.
 * - `runPeriodic` from /api/cron/jobs (an outside cron, every ~2 minutes):
 *   pg-boss maintenance, the order-confirmation sweep, and the evening summary
 *   once a day. A Postgres advisory lock lets only one call do this at a time.
 *
 * `main.ts` (local development, or any always-on host) runs the same handlers
 * with pg-boss workers instead.
 */
import pg from "pg";
import { PgBoss, type Job } from "pg-boss";
import {
  ORDER_CONFIRMATION_QUEUE,
  WHATSAPP_AGENT_QUEUE,
  type OrderConfirmationJob,
  type WhatsAppAgentJob,
} from "@crackastore/shared";
import { sendDailySummaries } from "./daily-summary";
import { processOrderConfirmationJob, runOrderConfirmationSweep } from "./order-confirmation";
import { processWhatsAppAgentJob } from "./whatsapp-agent";

const DAILY_SUMMARY_QUEUE = "daily-summary";
/** Arbitrary constant: the advisory lock for periodic work. */
const PERIODIC_LOCK = 72_120_261;
/** The evening summary goes out from this hour, Pakistan time. */
export const DAILY_SUMMARY_HOUR_PK = 21;

function ownerUrl(): string {
  const url = process.env.MIGRATE_DATABASE_URL;
  if (!url) throw new Error("MIGRATE_DATABASE_URL is not set (needed for the job queue)");
  return url;
}

/** A pg-boss client for one request: no background timers, small pool. */
export async function openBoss(url = ownerUrl()): Promise<PgBoss> {
  const boss = new PgBoss({ connectionString: url, max: 3, supervise: false, schedule: false });
  boss.on("error", (e) => console.error("[jobs] pg-boss error", e));
  await boss.start();
  // Same queue settings as main.ts; creating an existing queue is a no-op.
  await boss.createQueue(WHATSAPP_AGENT_QUEUE, { expireInSeconds: 120 });
  await boss.createQueue(ORDER_CONFIRMATION_QUEUE);
  await boss.createQueue(DAILY_SUMMARY_QUEUE);
  return boss;
}

export interface DrainReport {
  agent: number;
  confirmations: number;
  failed: number;
}

async function runOne<T>(
  boss: PgBoss,
  queue: string,
  handle: (data: T) => Promise<void>,
  report: DrainReport,
  key: "agent" | "confirmations",
): Promise<boolean> {
  const [job] = (await boss.fetch<T>(queue, { batchSize: 1, groupConcurrency: 1 })) as Job<T>[];
  if (!job) return false;
  const started = Date.now();
  try {
    await handle(job.data);
    await boss.complete(queue, job.id);
    report[key]++;
    console.info(`[jobs] ${queue} job ${job.id} done in ${Date.now() - started} ms`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // pg-boss retries it (retryLimit / retryDelay set when it was queued).
    await boss.fail(queue, job.id, { message });
    report.failed++;
    console.error(`[jobs] ${queue} job ${job.id} failed: ${message}`);
  }
  return true;
}

/**
 * Run queued jobs until both queues are empty (for this caller) or `deadline`
 * (ms timestamp) passes. Chat replies go first: a person is waiting on them.
 */
export async function drainQueues(boss: PgBoss, deadline: number): Promise<DrainReport> {
  const report: DrainReport = { agent: 0, confirmations: 0, failed: 0 };
  while (Date.now() < deadline) {
    const ranAgent = await runOne<WhatsAppAgentJob>(boss, WHATSAPP_AGENT_QUEUE, processWhatsAppAgentJob, report, "agent");
    if (ranAgent) continue;
    const ranConfirmation = await runOne<OrderConfirmationJob>(
      boss,
      ORDER_CONFIRMATION_QUEUE,
      processOrderConfirmationJob,
      report,
      "confirmations",
    );
    if (!ranConfirmation) break;
  }
  return report;
}

/** "2026-12-12" for `now` in Pakistan time (UTC+5, no DST). */
export function pakistanDay(now: Date): { day: string; hour: number } {
  const pk = new Date(now.getTime() + 5 * 3_600_000);
  return { day: pk.toISOString().slice(0, 10), hour: pk.getUTCHours() };
}

export interface PeriodicReport {
  ran: boolean;
  sweep?: Awaited<ReturnType<typeof runOrderConfirmationSweep>>;
  dailySummaries?: number;
}

/**
 * Maintenance, the confirmation sweep, and (once a day, after 21:00 Pakistan
 * time) the evening summary. Skips if another call is already doing this.
 */
export async function runPeriodic(boss: PgBoss, now = new Date(), url = ownerUrl()): Promise<PeriodicReport> {
  const lock = new pg.Client({ connectionString: url });
  await lock.connect();
  try {
    const { rows } = await lock.query<{ ok: boolean }>("select pg_try_advisory_lock($1) as ok", [PERIODIC_LOCK]);
    if (!rows[0]?.ok) return { ran: false };
    try {
      // Expire jobs left active by a timed-out function, apply retention.
      await boss.supervise();
      const report: PeriodicReport = { ran: true, sweep: await runOrderConfirmationSweep() };

      const { day, hour } = pakistanDay(now);
      if (hour >= DAILY_SUMMARY_HOUR_PK) {
        // The completed job for `day` marks the summary as sent.
        const done = await boss.findJobs(DAILY_SUMMARY_QUEUE, { key: day, limit: 1 });
        if (done.length === 0) {
          await boss.send(DAILY_SUMMARY_QUEUE, { day }, { singletonKey: day });
          const [job] = await boss.fetch(DAILY_SUMMARY_QUEUE, { batchSize: 1 });
          report.dailySummaries = await sendDailySummaries(undefined, now);
          if (job) await boss.complete(DAILY_SUMMARY_QUEUE, job.id);
        }
      }
      return report;
    } finally {
      await lock.query("select pg_advisory_unlock($1)", [PERIODIC_LOCK]);
    }
  } finally {
    await lock.end();
  }
}
