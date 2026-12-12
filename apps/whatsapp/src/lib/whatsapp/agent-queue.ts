import "server-only";

import { PgBoss } from "pg-boss";
import { WHATSAPP_AGENT_QUEUE, type WhatsAppAgentJob } from "@crackastore/shared";
import { whatsappLog } from "@/lib/whatsapp/logger";

let bossPromise: Promise<PgBoss> | null = null;

async function getBoss(): Promise<PgBoss> {
  if (!bossPromise) {
    bossPromise = (async () => {
      const url = process.env.MIGRATE_DATABASE_URL;
      if (!url) {
        throw new Error("MIGRATE_DATABASE_URL is not set (needed to enqueue WhatsApp agent jobs)");
      }
      const boss = new PgBoss(url);
      boss.on("error", (e) => {
        whatsappLog.error("pgboss.error", {
          error: e instanceof Error ? e.message : String(e),
        });
      });
      await boss.start();
      // Match worker: orphaned active jobs unblock the chat after 2 minutes.
      await boss.createQueue(WHATSAPP_AGENT_QUEUE, { expireInSeconds: 120 });
      return boss;
    })();
  }
  return bossPromise;
}

/**
 * Enqueue an inbound WhatsApp message for the worker (admin agent or customer
 * order flow). Same queue + per-session group so one chat never runs two turns.
 */
export async function enqueueWhatsAppAgentTurn(job: WhatsAppAgentJob): Promise<string | null> {
  const boss = await getBoss();
  const id = await boss.send(WHATSAPP_AGENT_QUEUE, job, {
    retryLimit: 2,
    retryDelay: 5,
    retryBackoff: true,
    expireInSeconds: 120,
    // One active turn per chat across workers.
    group: { id: job.sessionId },
  });
  whatsappLog.info("agent.enqueued", {
    jobId: id,
    tenantId: job.tenantId,
    sessionId: job.sessionId,
    messageId: job.messageId,
  });
  return id;
}

/** @deprecated Prefer enqueueWhatsAppAgentTurn — same implementation. */
export const enqueueAdminAgentTurn = enqueueWhatsAppAgentTurn;
