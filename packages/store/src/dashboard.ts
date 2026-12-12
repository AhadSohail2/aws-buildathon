import { withTenant, type ParcelStatus, type Tx } from "@crackastore/db";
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
    tx.order.count({ where: { cityMatch: null, status: "pending" } }),
    tx.order.count({ where: { packed: true, status: "pending" } }),
    tx.order.count({
      where: { status: "out_for_delivery", eta: { lte: new Date(today.getTime() + 86_400_000) } },
    }),
    tx.order.count({ where: { status: "pending", packed: false } }),
  ]);
  const count = (s: ParcelStatus) => byStatus.find((b) => b.status === s)?._count ?? 0;
  const orderTrend = Array.from({ length: 6 }, (_, i) => {
    const from = sixDaysAgo.getTime() + i * 86_400_000;
    return recent.filter((r) => r.placedAt.getTime() >= from && r.placedAt.getTime() < from + 86_400_000)
      .length;
  });
  const attention: DashboardSummary["attention"] = [];
  if (unmatched) {
    attention.push({
      id: "cities",
      tone: "red",
      text: `${unmatched} address${unmatched === 1 ? "" : "es"} need a city match`,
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

  return {
    orderTrend,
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
    syncedAt: new Date().toISOString(),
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
