import { PgBoss } from "pg-boss";
import {
  ORDER_CONFIRMATION_QUEUE,
  type OrderConfirmationJob,
  type OrderConfirmationReplyJob,
  type OrderConfirmationSendJob,
} from "./queues";

let bossPromise: Promise<PgBoss> | null = null;

async function getBoss(): Promise<PgBoss> {
  if (!bossPromise) {
    bossPromise = (async () => {
      const url = process.env.MIGRATE_DATABASE_URL;
      if (!url) {
        throw new Error("MIGRATE_DATABASE_URL is not set (needed to enqueue order confirmation jobs)");
      }
      const boss = new PgBoss(url);
      boss.on("error", (e) => {
        console.error("[order-confirmation-queue] pg-boss error", e);
      });
      await boss.start();
      await boss.createQueue(ORDER_CONFIRMATION_QUEUE);
      return boss;
    })();
  }
  return bossPromise;
}

async function enqueue(job: OrderConfirmationJob, groupId: string): Promise<string | null> {
  const boss = await getBoss();
  return boss.send(ORDER_CONFIRMATION_QUEUE, job, {
    retryLimit: 2,
    retryDelay: 5,
    retryBackoff: true,
    group: { id: groupId },
  });
}

/** Ask the worker to send (or retry) the initial confirmation WhatsApp. */
export async function enqueueOrderConfirmationSend(
  job: Omit<OrderConfirmationSendJob, "type">,
): Promise<string | null> {
  return enqueue(
    { type: "send", tenantId: job.tenantId, confirmationId: job.confirmationId },
    `confirm:${job.confirmationId}`,
  );
}

/** Ask the worker to handle one customer reply for an open confirmation. */
export async function enqueueOrderConfirmationReply(
  job: Omit<OrderConfirmationReplyJob, "type">,
): Promise<string | null> {
  return enqueue(
    {
      type: "reply",
      tenantId: job.tenantId,
      confirmationId: job.confirmationId,
      messageId: job.messageId,
    },
    `confirm:${job.confirmationId}`,
  );
}
