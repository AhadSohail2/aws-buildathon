import type { Prisma, Tx } from "@crackastore/db";
import type { SupplyCtx } from "./context";

export interface EventInput {
  kind: string;
  message: string;
  rfqId?: string | null;
  orderId?: string | null;
  supplierId?: string | null;
  data?: Prisma.InputJsonValue;
}

/** Append one entry to the timeline. Runs in the caller's transaction. */
export async function logEvent(tx: Tx, ctx: SupplyCtx, e: EventInput) {
  await tx.supplyEvent.create({
    data: {
      tenantId: ctx.merchantId,
      kind: e.kind,
      source: ctx.source,
      message: ctx.actorName && ctx.source !== "system" ? `${e.message} (${ctx.actorName})` : e.message,
      rfqId: e.rfqId ?? null,
      orderId: e.orderId ?? null,
      supplierId: e.supplierId ?? null,
      data: e.data,
    },
  });
}
