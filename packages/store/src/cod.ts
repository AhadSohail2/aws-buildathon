import {
  withTenant,
  type Dispute as DbDispute,
  type DisputeParcel as DbDisputeParcel,
  type SettlementBatch as DbSettlement,
  type Tx,
} from "@crackastore/db";
import { ledgerTotals } from "./ledger";
import { iso } from "./time";
import type { CodSummary, Dispute } from "./types";

function toDispute(
  d: DbDispute & { batch: DbSettlement; parcels: DbDisputeParcel[] },
): Dispute {
  return {
    id: d.id,
    courier: d.batch.courier,
    batch: d.batch.batch,
    openedAt: iso(d.openedAt),
    resolvedAt: iso(d.resolvedAt),
    parcels: d.parcels.map((p) => ({
      orderNumber: p.orderNumber,
      deliveredAt: p.deliveredAt.toISOString(),
      amount: p.amount,
    })),
  };
}

export async function getCodSummaryTx(tx: Tx): Promise<CodSummary | null> {
  const batches = await tx.settlementBatch.findMany({ where: { status: { not: "paid" } } });
  if (!batches.length) return null;
  const short =
    (await tx.disputeParcel.aggregate({
      where: { dispute: { resolvedAt: null } },
      _sum: { amount: true },
    }))._sum.amount ?? 0;
  const t = ledgerTotals(batches, short);
  const weekOf = batches.map((b) => b.weekOf).sort((a, b) => a.getTime() - b.getTime())[0]!;
  return { weekOf: weekOf.toISOString().slice(0, 10), ...t };
}

export async function getCodSummary(tenantId: string): Promise<CodSummary | null> {
  return withTenant(tenantId, (tx) => getCodSummaryTx(tx));
}

export async function listDisputesTx(tx: Tx): Promise<Dispute[]> {
  return (
    await tx.dispute.findMany({
      where: { resolvedAt: null },
      include: { batch: true, parcels: { orderBy: { deliveredAt: "desc" } } },
    })
  ).map(toDispute);
}

export async function listDisputes(tenantId: string): Promise<Dispute[]> {
  return withTenant(tenantId, (tx) => listDisputesTx(tx));
}
