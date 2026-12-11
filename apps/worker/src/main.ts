/**
 * Background worker: courier sync, daily summary, and WhatsApp admin agent.
 * pg-boss keeps its own tables in the `pgboss` schema and connects as the
 * owner; tenant data is read through the RLS-bound app role.
 */
import "@crackastore/env/load";
import { PgBoss } from "pg-boss";
import { WHATSAPP_AGENT_QUEUE, type WhatsAppAgentJob } from "@crackastore/shared";
import { sendDailySummaries } from "./daily-summary";
import { syncCouriers } from "./sync";
import { processWhatsAppAgentJob } from "./whatsapp-agent";

const QUEUE = "courier-sync";
const ownerUrl = process.env.MIGRATE_DATABASE_URL;
if (!ownerUrl) throw new Error("MIGRATE_DATABASE_URL is not set");

const boss = new PgBoss(ownerUrl);
boss.on("error", (e) => console.error("[worker] pg-boss error", e));

await boss.start();
await boss.createQueue(QUEUE);
// Every 2 minutes. Only active shipments are polled, so this stays cheap.
await boss.schedule(QUEUE, "*/2 * * * *", null, { tz: "Asia/Karachi" });

await boss.work(QUEUE, async () => {
  const started = Date.now();
  const r = await syncCouriers();
  console.info(
    `[worker] courier-sync: ${r.updated}/${r.checked} shipments updated across ${r.tenants} stores in ${Date.now() - started} ms` +
      (r.errors.length ? `; ${r.errors.length} errors` : ""),
  );
  for (const e of r.errors) console.warn(`[worker]   ${e.tenantId} #${e.order}: ${e.error}`);
});

// Evening summary email for stores that opted in.
await boss.createQueue("daily-summary");
await boss.schedule("daily-summary", "0 21 * * *", null, { tz: "Asia/Karachi" });
await boss.work("daily-summary", async () => {
  const sent = await sendDailySummaries();
  console.info(`[worker] daily-summary: ${sent} emails`);
});

// WhatsApp admin agent: one active turn per chat (groupConcurrency: 1).
await boss.createQueue(WHATSAPP_AGENT_QUEUE);
await boss.work(
  WHATSAPP_AGENT_QUEUE,
  { batchSize: 1, groupConcurrency: 1 },
  async (jobs) => {
    for (const job of jobs) {
      const data = job.data as WhatsAppAgentJob;
      const started = Date.now();
      try {
        await processWhatsAppAgentJob(data);
        console.info(
          `[worker] whatsapp-agent job ${job.id} done in ${Date.now() - started} ms` +
            ` session=${data.sessionId} message=${data.messageId}`,
        );
      } catch (error) {
        console.error(
          `[worker] whatsapp-agent job ${job.id} failed:` +
            ` ${error instanceof Error ? error.message : String(error)}`,
        );
        throw error;
      }
    }
  },
);

// Kick one run on start so a fresh deploy doesn't wait for the next tick.
await boss.send(QUEUE, {});
console.info("[worker] started");

const stop = async () => {
  await boss.stop({ graceful: true });
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
