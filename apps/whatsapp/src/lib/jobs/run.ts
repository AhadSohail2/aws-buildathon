import "server-only";

import { drainQueues, openBoss, runPeriodic, type DrainReport, type PeriodicReport } from "@crackastore/worker/jobs";
import { after } from "next/server";

/**
 * True where no always-on worker runs (Vercel): jobs then run inside these
 * functions. Locally `pnpm dev` starts apps/worker, which does it instead.
 */
export const jobsRunInline = () => process.env.RUN_JOBS_INLINE === "1";

export interface RunReport {
  ok: boolean;
  queues?: DrainReport;
  periodic?: PeriodicReport;
  error?: string;
}

export async function runJobs({ periodic, budgetMs }: { periodic: boolean; budgetMs: number }): Promise<RunReport> {
  const deadline = Date.now() + budgetMs;
  let boss: Awaited<ReturnType<typeof openBoss>> | null = null;
  try {
    boss = await openBoss();
    const report: RunReport = { ok: true };
    // Waiting chats first, then the periodic work with whatever time is left.
    report.queues = await drainQueues(boss, deadline);
    if (periodic) report.periodic = await runPeriodic(boss);
    return report;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[jobs] run failed: ${message}`);
    return { ok: false, error: message };
  } finally {
    await boss?.stop({ graceful: false, close: true }).catch(() => {});
  }
}

/**
 * Run the queued jobs once this request has been answered (Next's `after`
 * keeps the function alive until they finish). Call right after queuing a
 * job. Does nothing where an always-on worker runs.
 */
export function runJobsAfterResponse(): void {
  if (!jobsRunInline()) return;
  after(async () => {
    const report = await runJobs({ periodic: false, budgetMs: 40_000 });
    if (!report.ok) console.error(`[jobs] after-response run failed: ${report.error}`);
  });
}
