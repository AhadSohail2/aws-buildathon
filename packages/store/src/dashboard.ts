import { withTenant, type ParcelStatus, type Tx } from "@crackastore/db";
import { ledgerTotals } from "./ledger";
import { startOfToday } from "./time";
import type { DashboardPlanContext, DashboardSummary } from "./types";

export async function getDashboardTx(
  tx: Tx,
  plan?: DashboardPlanContext,
): Promise<DashboardSummary> {
  const today = startOfToday();
  const sixDaysAgo = new Date(today.getTime() - 5 * 86_400_000);
  const [
    byStatus,
    ordersToday,
    ordersYesterday,
    recent,
    batches,
    disputes,
    accounts,
    unmatched,
    ready,
    arriving,
    toConfirm,
  ] = await Promise.all([
    tx.order.groupBy({ by: ["status"], _count: true }),
    tx.order.count({ where: { placedAt: { gte: today } } }),
    tx.order.count({
      where: { placedAt: { gte: new Date(today.getTime() - 86_400_000), lt: today } },
    }),
    tx.order.findMany({ where: { placedAt: { gte: sixDaysAgo } }, select: { placedAt: true } }),
    tx.settlementBatch.findMany({ where: { status: { not: "paid" } } }),
    tx.disputeParcel.aggregate({
      where: { dispute: { resolvedAt: null } },
      _sum: { amount: true },
    }),
    tx.courierAccount.findMany({ where: { connected: true }, select: { lastSyncedAt: true } }),
    tx.order.count({ where: { cityMatch: null, status: "pending" } }),
    tx.order.count({ where: { packed: true, status: "pending" } }),
    tx.order.count({
      where: { status: "out_for_delivery", eta: { lte: new Date(today.getTime() + 86_400_000) } },
    }),
    tx.order.count({ where: { status: "pending", packed: false } }),
  ]);
  const count = (s: ParcelStatus) => byStatus.find((b) => b.status === s)?._count ?? 0;
  const short = disputes._sum.amount ?? 0;
  const ledger = ledgerTotals(batches, short);
  const trend = Array.from({ length: 6 }, (_, i) => {
    const from = sixDaysAgo.getTime() + i * 86_400_000;
    return recent.filter((r) => r.placedAt.getTime() >= from && r.placedAt.getTime() < from + 86_400_000)
      .length;
  });
  const synced = accounts.map((a) => a.lastSyncedAt?.getTime() ?? 0).reduce((a, b) => Math.max(a, b), 0);
  const shortBatch = batches.find((b) => b.status === "mismatch");
  const attention: DashboardSummary["attention"] = [];
  if (unmatched) {
    attention.push({
      id: "cities",
      tone: "red",
      text: `${unmatched} address${unmatched === 1 ? "" : "es"} couriers can’t match`,
      href: "/admin/dispatch",
    });
  }
  if (count("attempt_failed")) {
    attention.push({
      id: "failed",
      tone: "gold",
      text: `${count("attempt_failed")} failed deliveries need a call`,
      href: "/admin/orders",
    });
  }
  if (plan && plan.ordersUsed >= plan.ordersPerMonth * 0.9) {
    attention.push({
      id: "plan",
      tone: "gold",
      text: `${plan.ordersUsed.toLocaleString("en-US")} of ${plan.ordersPerMonth.toLocaleString("en-US")} orders used this month`,
      href: "/admin/settings/billing",
    });
  }
  if (short && shortBatch) {
    attention.push({
      id: "short",
      tone: "mute",
      text: `COD short by Rs ${(short / 100).toLocaleString("en-US")} on ${shortBatch.batch}`,
      href: "/admin/cod",
    });
  }

  return {
    codWaiting: ledger.expected - ledger.remitted,
    codParcels: ledger.parcels,
    codCouriers: ledger.courierCount,
    codTrend: trend,
    ordersToday,
    ordersTrendPct: ordersYesterday
      ? Math.round(((ordersToday - ordersYesterday) / ordersYesterday) * 100)
      : 0,
    toConfirm,
    outForDelivery: count("out_for_delivery"),
    arrivingTonight: arriving,
    returnsToReview: count("returned") + count("attempt_failed"),
    returnsNeedCall: count("attempt_failed"),
    pipeline: {
      booked: count("booked"),
      picked_up: count("picked_up"),
      in_transit: count("in_transit"),
      out_for_delivery: count("out_for_delivery"),
      delivered: count("delivered"),
      attempt_failed: count("attempt_failed"),
      returned: count("returned"),
    },
    syncedAt: new Date(synced || Date.now()).toISOString(),
    readyToShip: ready,
    attention,
  };
}

export async function getDashboard(
  tenantId: string,
  plan?: DashboardPlanContext,
): Promise<DashboardSummary> {
  return withTenant(tenantId, (tx) => getDashboardTx(tx, plan));
}
