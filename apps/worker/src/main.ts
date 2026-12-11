/**
 * Background worker: daily summary and WhatsApp admin agent.
 * pg-boss keeps its own tables in the `pgboss` schema and connects as the
 * owner; tenant data is read through the RLS-bound app role.
 */
import "@crackastore/env/load";
import { PgBoss } from "pg-boss";
import { WHATSAPP_AGENT_QUEUE, type WhatsAppAgentJob } from "@crackastore/shared";
import { sendDailySummaries } from "./daily-summary";
import { processWhatsAppAgentJob } from "./whatsapp-agent";

const ownerUrl = process.env.MIGRATE_DATABASE_URL;
if (!ownerUrl) throw new Error("MIGRATE_DATABASE_URL is not set");

const boss = new PgBoss(ownerUrl);
boss.on("error", (e) => console.error("[worker] pg-boss error", e));

await boss.start();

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

console.info("[worker] started");

const stop = async () => {
  await boss.stop({ graceful: true });
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
