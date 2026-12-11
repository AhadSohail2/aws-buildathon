import {
  orderTotal,
  stageOf,
  type CustomerDetail,
  type DashboardSummary,
  type Dispute,
  type Order,
  type StockProduct,
} from "@crackastore/store";
import { formatRs, paisaToPkr } from "../money";

export function formatOrderBrief(o: Order) {
  const total = orderTotal(o);
  return {
    orderNumber: o.number,
    stage: stageOf(o),
    packed: o.packed,
    confirmationStatus: o.confirmationStatus,
    needsAttention: o.confirmation?.needsAttention ?? false,
    escalationReason: o.confirmation?.escalationReason ?? null,
    placedAt: o.placedAt,
    customer: {
      name: o.customer.name,
      phone: o.customer.phone,
      city: o.customer.city,
      address: o.customer.address,
    },
    cityMatch: o.cityMatch,
    courier: o.courier,
    trackingNo: o.trackingNo ?? null,
    currency: "PKR" as const,
    deliveryFee: paisaToPkr(o.deliveryFee),
    total: paisaToPkr(total),
    totalLabel: formatRs(total),
    lines: o.lines.map((l) => ({
      name: l.name,
      variant: l.variant,
      sku: l.sku,
      qty: l.qty,
      unitPrice: paisaToPkr(l.unitPrice),
    })),
    customerHistory: o.customer.history,
    confirmationEvents: o.confirmation?.events?.map((e) => ({
      type: e.type,
      intent: e.intent ?? null,
      note: e.note ?? null,
      at: e.createdAt,
    })) ?? null,
  };
}

export function formatDashboard(d: DashboardSummary) {
  return {
    currency: "PKR" as const,
    ordersToday: d.ordersToday,
    ordersTrendPct: d.ordersTrendPct,
    toConfirm: d.toConfirm,
    readyToShip: d.readyToShip,
    outForDelivery: d.outForDelivery,
    returnsNeedCall: d.returnsNeedCall,
    codWaiting: paisaToPkr(d.codWaiting),
    codWaitingLabel: formatRs(d.codWaiting),
    codParcels: d.codParcels,
    pipeline: d.pipeline,
    attention: d.attention.map((a) => a.text),
  };
}

export function formatCustomer(c: CustomerDetail) {
  return {
    phone: c.phone,
    name: c.name,
    city: c.city,
    orders: c.orders,
    delivered: c.delivered,
    returned: c.returned,
    failed: c.failed,
    currency: "PKR" as const,
    spent: paisaToPkr(c.spent),
    spentLabel: formatRs(c.spent),
    risk: c.risk,
    blocked: Boolean(c.blocked),
    note: c.note ?? null,
    lastOrderNumber: c.lastOrderNumber,
    lastOrderAt: c.lastOrderAt,
    addresses: c.addresses.slice(0, 3),
  };
}

export function formatDispute(d: Dispute) {
  return {
    courier: d.courier,
    batch: d.batch,
    openedAt: d.openedAt ?? null,
    currency: "PKR" as const,
    parcels: d.parcels.map((p) => ({
      orderNumber: p.orderNumber,
      deliveredAt: p.deliveredAt,
      amount: paisaToPkr(p.amount),
      amountLabel: formatRs(p.amount),
    })),
  };
}

export function formatStock(p: StockProduct) {
  return {
    name: p.name,
    sku: p.sku,
    stock: p.stock,
    lowStockAt: p.lowStockAt,
    status: p.status,
    state: p.state,
  };
}
