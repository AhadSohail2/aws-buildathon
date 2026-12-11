import "server-only";

import {
  Prisma,
  withTenant,
  type Dispute as DbDispute,
  type DisputeParcel as DbDisputeParcel,
  type Product as DbProduct,
  type SettlementBatch as DbSettlement,
  type Tx,
} from "@crackastore/db";
import { maskSecret } from "@crackastore/db/crypto";
import type { CourierId, ParcelStatus } from "@crackastore/ui";
import type { Block, StorePage } from "../storefront/blocks";
import { STORES_CNAME_TARGET } from "../config";
import { planFor } from "../plans";
import { fromJson } from "./json";
import { AUTO_COURIER_BY_CITY, COURIER_CITIES, COURIER_FIELD_LABELS } from "./couriers";
import { orderWhere, viewWhere } from "../orders/filter";
import { ORDER_VIEWS, type OrderView } from "../orders/status";
import type { Repository } from "./repository";
import { normalisePkMobile } from "../phone";
import type {
  CourierAccountView,
  CustomerDetail,
  CustomerSort,
  CustomerSummary,
  CustomerView,
  DashboardSummary,
  InventoryEvent,
  Order,
  OrderLabelSummary,
  ProductFilter,
  ProductOrder,
  ProductSort,
  ProductView,
  Product,
  ProductArt,
  ProductImage,
  ProductOption,
  Dispute,
  SettlementBatch,
  SettlementFilter,
  SettlementView,
  Tenant,
} from "./types";

type DbOrder = Awaited<ReturnType<typeof findOrders>>[number];

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : undefined);
const startOfToday = () => {
  // Day boundary in Pakistan time.
  const pk = new Date(Date.now() + 5 * 3600_000);
  pk.setUTCHours(0, 0, 0, 0);
  return new Date(pk.getTime() - 5 * 3600_000);
};

// ----------------------------------------------------------- customers

type CustomerRow = {
  phone: string; name: string; city: string; orders: number; delivered: number; returned: number; failed: number;
  spent: bigint | number; last_at: Date; first_at: Date; last_number: number; risk: CustomerSummary["risk"]; blocked: boolean;
};

const toCustomer = (r: CustomerRow): CustomerSummary => ({
  phone: r.phone, name: r.name, city: r.city, orders: r.orders, delivered: r.delivered, returned: r.returned, failed: r.failed,
  spent: Number(r.spent), lastOrderAt: r.last_at.toISOString(), firstOrderAt: r.first_at.toISOString(), lastOrderNumber: r.last_number,
  risk: r.risk, blocked: r.blocked,
});

const CUSTOMER_SORT_SQL: Record<CustomerSort, Prisma.Sql> = {
  recent: Prisma.sql`last_at DESC`,
  orders: Prisma.sql`orders DESC, last_at DESC`,
  spent: Prisma.sql`spent DESC`,
  name: Prisma.sql`lower(name) ASC`,
};

function customerViewSql(view: CustomerView): Prisma.Sql {
  if (view === "blocked") return Prisma.sql`blocked`;
  if (view === "all") return Prisma.sql`TRUE`;
  return Prisma.sql`risk = ${view}`;
}

/**
 * One row per customer phone across non-cancelled orders, with return risk
 * and the block flag. Runs inside withTenant, so RLS limits it to one store.
 */
function customersCte(q?: string | null, exactPhone?: string): Prisma.Sql {
  const search = (q ?? "").trim().slice(0, 100);
  const phone = exactPhone ?? (search ? normalisePkMobile(search) : null);
  // Escape LIKE wildcards so "50%" searches literally.
  const like = `%${search.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
  const where = phone
    ? Prisma.sql`o."customerPhone" = ${phone}`
    : search
      ? Prisma.sql`(o."customerName" ILIKE ${like} OR o."customerCity" ILIKE ${like} OR o."customerPhone" ILIKE ${like})`
      : Prisma.sql`TRUE`;
  return Prisma.sql`
    WITH o AS (
      SELECT o."customerPhone" AS phone, o."customerName" AS name, o."customerCity" AS city, o.number, o.status, o."placedAt",
        o."deliveryFee" + COALESCE((SELECT SUM(l.qty * l."unitPrice") FROM order_lines l WHERE l."orderId" = o.id), 0) AS total
      FROM orders o
      WHERE o.status <> 'cancelled' AND ${where}
    ), g AS (
      SELECT phone,
        (array_agg(name ORDER BY "placedAt" DESC))[1] AS name,
        (array_agg(city ORDER BY "placedAt" DESC))[1] AS city,
        COUNT(*)::int AS orders,
        COUNT(*) FILTER (WHERE status = 'delivered')::int AS delivered,
        COUNT(*) FILTER (WHERE status = 'returned')::int AS returned,
        COUNT(*) FILTER (WHERE status = 'attempt_failed')::int AS failed,
        SUM(total)::bigint AS spent,
        MAX("placedAt") AS last_at,
        MIN("placedAt") AS first_at,
        (array_agg(number ORDER BY "placedAt" DESC))[1] AS last_number
      FROM o GROUP BY phone
    ), c AS (
      SELECT g.*,
        CASE
          WHEN g.returned + g.failed = 0 THEN 'low'
          WHEN (g.returned + g.failed)::float / NULLIF(g.delivered + g.returned + g.failed, 0) >= 0.5 THEN 'high'
          ELSE 'watch'
        END AS risk,
        COALESCE(p.blocked, false) AS blocked
      FROM g LEFT JOIN customer_profiles p ON p.phone = g.phone
    )`;
}

const SETTLEMENT_VIEWS: SettlementView[] = ["all", "scheduled", "mismatch", "paid"];

function settlementWhere(f: SettlementFilter = {}): Prisma.SettlementBatchWhereInput {
  return {
    ...(f.view && f.view !== "all" ? { status: f.view } : {}),
    ...(f.courier ? { courier: f.courier } : {}),
  };
}

function toSettlement(b: DbSettlement): SettlementBatch {
  return {
    id: b.id, courier: b.courier, batch: b.batch, expected: b.expected, remitted: b.remitted, status: b.status,
    paysOn: b.paysOn ?? undefined, collected: b.collected, parcels: b.parcels, weekOf: b.weekOf.toISOString(),
    paidAt: iso(b.paidAt), reference: b.reference ?? undefined, note: b.note ?? undefined,
  };
}

function toDispute(d: DbDispute & { batch: DbSettlement; parcels: DbDisputeParcel[] }): Dispute {
  return {
    id: d.id, courier: d.batch.courier, batch: d.batch.batch, openedAt: iso(d.openedAt), resolvedAt: iso(d.resolvedAt),
    parcels: d.parcels.map((p) => ({ orderNumber: p.orderNumber, deliveredAt: p.deliveredAt.toISOString(), amount: p.amount })),
  };
}

const PRODUCT_ORDER: Record<ProductSort, Prisma.ProductOrderByWithRelationInput[]> = {
  newest: [{ createdAt: "desc" }],
  oldest: [{ createdAt: "asc" }],
  name: [{ name: "asc" }],
  best: [{ sold30d: "desc" }, { name: "asc" }],
  price_desc: [{ price: "desc" }],
  price_asc: [{ price: "asc" }],
  stock_asc: [{ stock: "asc" }, { name: "asc" }],
  stock_desc: [{ stock: "desc" }, { name: "asc" }],
};
const PRODUCT_VIEW_IDS: ProductView[] = ["all", "active", "draft", "low", "out"];

/** Prisma condition for the admin product list (tenant scoping comes from RLS). */
function productWhere(tx: Tx, f: ProductFilter = {}): Prisma.ProductWhereInput {
  const and: Prisma.ProductWhereInput[] = [];
  if (f.view === "active" || f.view === "draft") and.push({ status: f.view });
  if (f.view === "out") and.push({ stock: { lte: 0 } });
  if (f.view === "low") and.push({ stock: { gt: 0 } }, { stock: { lte: tx.product.fields.lowStockAt } });
  const q = f.q?.trim();
  if (q) {
    and.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { sku: { contains: q, mode: "insensitive" } },
        { barcode: { equals: q } },
        { collection: { contains: q, mode: "insensitive" } },
        { tags: { has: q } },
      ],
    });
  }
  if (f.collection) and.push({ collection: f.collection });
  return and.length ? { AND: and } : {};
}

function findOrders(tx: Tx, where: Prisma.OrderWhereInput = {}, page?: { take: number; skip: number }) {
  return tx.order.findMany({
    where,
    orderBy: { number: "desc" },
    ...(page ? { take: Math.min(Math.max(page.take, 1), 500), skip: Math.max(page.skip, 0) } : {}),
    include: {
      lines: true,
      events: { orderBy: { position: "asc" } },
      labels: { include: { label: { select: { id: true, name: true, color: true } } } },
    },
  });
}

export function toProduct(p: DbProduct): Product {
  const art = fromJson<ProductArt>(p.art);
  const colors = fromJson<ProductOption[]>(p.colors) ?? [];
  return {
    id: p.id, tenantId: p.tenantId, slug: p.slug, name: p.name, sku: p.sku, status: p.status,
    variantCount: p.variantCount, stock: p.stock, lowStockAt: p.lowStockAt, price: p.price,
    compareAtPrice: p.compareAtPrice ?? undefined, costPrice: p.costPrice ?? undefined, sold30d: p.sold30d, art,
    description: p.description, images: fromJson<ProductImage[]>(p.images) ?? [], weightGrams: p.weightGrams, tags: p.tags,
    colors: colors.length ? colors : [{ name: "Default", hex: art.base, art }],
    sizes: p.sizes, collection: p.collection, createdAt: p.createdAt.toISOString(), updatedAt: p.updatedAt.toISOString(),
    barcode: p.barcode ?? undefined, seoTitle: p.seoTitle ?? undefined, seoDescription: p.seoDescription ?? undefined,
  };
}

export function toOrder(o: DbOrder): Order {
  return {
    id: o.id, tenantId: o.tenantId, number: o.number, placedAt: o.placedAt.toISOString(),
    customer: {
      name: o.customerName, phone: o.customerPhone, city: o.customerCity, address: o.customerAddress,
      history: { delivered: 0, returned: 0, refused: 0 },
    },
    lines: o.lines.map((l) => ({
      productId: l.productId ?? "", name: l.name, variant: l.variant, sku: l.sku, qty: l.qty, unitPrice: l.unitPrice, art: fromJson<ProductArt>(l.art),
    })),
    deliveryFee: o.deliveryFee, courier: o.courier, status: o.status, trackingNo: o.trackingNo ?? undefined,
    weightKg: o.weightGrams / 1000, cityInput: o.cityInput, cityMatch: o.cityMatch, packed: o.packed,
    rider: o.riderName ? { name: o.riderName, phoneMasked: o.riderPhoneMasked ?? "" } : undefined,
    events: o.events.map((e) => ({
      id: e.id, title: e.title, at: iso(e.at), note: e.note ?? undefined, status: e.status, expected: iso(e.expected),
    })),
    eta: iso(o.eta),
    labels: o.labels.map((l) => l.label).sort((a, b) => a.name.localeCompare(b.name)),
    internalNote: o.internalNote ?? undefined,
  };
}

const orderTotal = (o: { lines: Array<{ qty: number; unitPrice: number }>; deliveryFee: number }) =>
  o.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0) + o.deliveryFee;

/** Repository backed by Postgres. Every query runs under RLS for `tenant`. */
export function createPrismaRepository(tenant: Tenant): Repository {
  const run = <T>(fn: (tx: Tx) => Promise<T>) => withTenant(tenant.id, fn);

  const ledgerTotals = (batches: Array<{ expected: number; collected: number; remitted: number; parcels: number; courier: CourierId }>, short: number) => {
    const expected = batches.reduce((s, b) => s + b.expected, 0);
    const collected = batches.reduce((s, b) => s + b.collected, 0);
    const remitted = batches.reduce((s, b) => s + b.remitted, 0);
    return {
      expected, remitted, short,
      heldByCouriers: collected - remitted,
      withCustomers: Math.max(0, expected - collected - short),
      parcels: batches.reduce((s, b) => s + b.parcels, 0),
      courierCount: new Set(batches.map((b) => b.courier)).size,
    };
  };

  return {
    tenant,
    now: () => new Date().toISOString(),

    listProducts: () => run(async (tx) => (await tx.product.findMany({ orderBy: { createdAt: "desc" } })).map(toProduct)),
    listProductsPage: (filter, page) => run(async (tx) =>
      (await tx.product.findMany({
        where: productWhere(tx, filter),
        orderBy: [...PRODUCT_ORDER[filter.sort ?? "newest"], { id: "asc" }],
        take: Math.min(Math.max(page.take, 1), 200),
        skip: Math.max(page.skip, 0),
      })).map(toProduct)),
    countProductViews: (filter) => run(async (tx) => {
      const counts = await Promise.all(PRODUCT_VIEW_IDS.map((view) => tx.product.count({ where: productWhere(tx, { ...filter, view }) })));
      return Object.fromEntries(PRODUCT_VIEW_IDS.map((v, i) => [v, counts[i]!])) as Record<ProductView, number>;
    }),
    listCollections: () => run(async (tx) => {
      const rows = await tx.product.findMany({ where: { collection: { not: "" } }, distinct: ["collection"], select: { collection: true }, orderBy: { collection: "asc" } });
      return rows.map((r) => r.collection);
    }),
    getProduct: (id) => run(async (tx) => {
      const p = await tx.product.findFirst({ where: { id } });
      return p ? toProduct(p) : null;
    }),
    listInventoryEvents: (productId, take = 20) => run(async (tx): Promise<InventoryEvent[]> => {
      const rows = await tx.inventoryEvent.findMany({ where: { productId }, orderBy: { createdAt: "desc" }, take });
      return rows.map((e) => ({
        id: e.id, delta: e.delta, stockAfter: e.stockAfter, reason: e.reason, note: e.note ?? undefined,
        actor: e.actor ?? undefined, orderNumber: e.orderNumber ?? undefined, at: e.createdAt.toISOString(),
      }));
    }),
    listProductOrders: (productId, take = 10) => run(async (tx): Promise<ProductOrder[]> => {
      const lines = await tx.orderLine.findMany({
        where: { productId },
        orderBy: { order: { placedAt: "desc" } },
        take,
        select: { qty: true, variant: true, order: { select: { number: true, placedAt: true, customerName: true, status: true, packed: true } } },
      });
      return lines.map((l) => ({
        number: l.order.number, placedAt: l.order.placedAt.toISOString(), customer: l.order.customerName,
        qty: l.qty, variant: l.variant, status: l.order.status, packed: l.order.packed,
      }));
    }),
    getProductBySlug: (slug) => run(async (tx) => {
      const p = await tx.product.findUnique({ where: { tenantId_slug: { tenantId: tenant.id, slug } } });
      return p ? toProduct(p) : null;
    }),

    listOrders: (filter, page) => run(async (tx) => (await findOrders(tx, orderWhere(filter), page)).map(toOrder)),
    countOrderViews: (filter) => run(async (tx) => {
      const base = orderWhere(filter);
      const counts = await Promise.all(
        ORDER_VIEWS.map((v) => tx.order.count({ where: { AND: [base, viewWhere(v.id)] } })),
      );
      return Object.fromEntries(ORDER_VIEWS.map((v, i) => [v.id, counts[i]!])) as Record<OrderView, number>;
    }),
    listOrderLabels: () => run(async (tx): Promise<OrderLabelSummary[]> => {
      const rows = await tx.orderLabel.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { orders: true } } } });
      return rows.map((l) => ({ id: l.id, name: l.name, color: l.color, count: l._count.orders }));
    }),
    getOrderByNumber: (number) => run(async (tx) => {
      const [o] = await findOrders(tx, { number });
      if (!o) return null;
      const order = toOrder(o);
      // Customer history across this store, by phone.
      const past = await tx.order.groupBy({ by: ["status"], where: { customerPhone: o.customerPhone, NOT: { id: o.id } }, _count: true });
      const count = (s: ParcelStatus) => past.find((p) => p.status === s)?._count ?? 0;
      order.customer.history = { delivered: count("delivered"), returned: count("returned"), refused: count("attempt_failed") };
      return order;
    }),
    getOrderByPublicId: (id) => run(async (tx) => {
      const [o] = await findOrders(tx, { id });
      return o ? toOrder(o) : null;
    }),
    listReadyToShip: () => run(async (tx) => {
      const rows = await findOrders(tx, { packed: true, status: "pending" });
      return rows.map(toOrder).map((o) => ({
        ...o,
        courier: o.courier ?? (o.cityMatch ? (AUTO_COURIER_BY_CITY[o.cityMatch] ?? null) : null),
      }));
    }),

    getDashboard: () => run(async (tx): Promise<DashboardSummary> => {
      const today = startOfToday();
      const sixDaysAgo = new Date(today.getTime() - 5 * 86_400_000);
      const [byStatus, ordersToday, ordersYesterday, recent, batches, disputes, accounts, unmatched, ready, arriving] = await Promise.all([
        tx.order.groupBy({ by: ["status"], _count: true }),
        tx.order.count({ where: { placedAt: { gte: today } } }),
        tx.order.count({ where: { placedAt: { gte: new Date(today.getTime() - 86_400_000), lt: today } } }),
        tx.order.findMany({ where: { placedAt: { gte: sixDaysAgo } }, select: { placedAt: true } }),
        tx.settlementBatch.findMany({ where: { status: { not: "paid" } } }),
        tx.disputeParcel.aggregate({ where: { dispute: { resolvedAt: null } }, _sum: { amount: true } }),
        tx.courierAccount.findMany({ where: { connected: true }, select: { lastSyncedAt: true } }),
        tx.order.count({ where: { cityMatch: null, status: "pending" } }),
        tx.order.count({ where: { packed: true, status: "pending" } }),
        tx.order.count({ where: { status: "out_for_delivery", eta: { lte: new Date(today.getTime() + 86_400_000) } } }),
      ]);
      const count = (s: ParcelStatus) => byStatus.find((b) => b.status === s)?._count ?? 0;
      const short = disputes._sum.amount ?? 0;
      const ledger = ledgerTotals(batches, short);
      const trend = Array.from({ length: 6 }, (_, i) => {
        const from = sixDaysAgo.getTime() + i * 86_400_000;
        return recent.filter((r) => r.placedAt.getTime() >= from && r.placedAt.getTime() < from + 86_400_000).length;
      });
      const synced = accounts.map((a) => a.lastSyncedAt?.getTime() ?? 0).reduce((a, b) => Math.max(a, b), 0);
      const shortBatch = batches.find((b) => b.status === "mismatch");
      const attention: DashboardSummary["attention"] = [];
      if (unmatched) attention.push({ id: "cities", tone: "red", text: `${unmatched} address${unmatched === 1 ? "" : "es"} couriers can’t match`, href: "/admin/dispatch" });
      if (count("attempt_failed")) attention.push({ id: "failed", tone: "gold", text: `${count("attempt_failed")} failed deliveries need a call`, href: "/admin/orders" });
      const plan = planFor(tenant.plan.name);
      if (tenant.plan.ordersUsed >= plan.ordersPerMonth * 0.9) {
        attention.push({ id: "plan", tone: "gold", text: `${tenant.plan.ordersUsed.toLocaleString("en-US")} of ${plan.ordersPerMonth.toLocaleString("en-US")} orders used this month`, href: "/admin/settings/billing" });
      }
      if (short && shortBatch) attention.push({ id: "short", tone: "mute", text: `COD short by Rs ${(short / 100).toLocaleString("en-US")} on ${shortBatch.batch}`, href: "/admin/cod" });

      return {
        codWaiting: ledger.expected - ledger.remitted,
        codParcels: ledger.parcels,
        codCouriers: ledger.courierCount,
        codTrend: trend,
        ordersToday,
        ordersTrendPct: ordersYesterday ? Math.round(((ordersToday - ordersYesterday) / ordersYesterday) * 100) : 0,
        outForDelivery: count("out_for_delivery"),
        arrivingTonight: arriving,
        returnsToReview: count("returned") + count("attempt_failed"),
        returnsNeedCall: count("attempt_failed"),
        pipeline: {
          booked: count("booked"), picked_up: count("picked_up"), in_transit: count("in_transit"),
          out_for_delivery: count("out_for_delivery"), delivered: count("delivered"),
          attempt_failed: count("attempt_failed"), returned: count("returned"),
        },
        syncedAt: new Date(synced || Date.now()).toISOString(),
        readyToShip: ready,
        attention,
      };
    }),

    getCodSummary: () => run(async (tx) => {
      const batches = await tx.settlementBatch.findMany({ where: { status: { not: "paid" } } });
      if (!batches.length) return null;
      const short = (await tx.disputeParcel.aggregate({ where: { dispute: { resolvedAt: null } }, _sum: { amount: true } }))._sum.amount ?? 0;
      const t = ledgerTotals(batches, short);
      const weekOf = batches.map((b) => b.weekOf).sort((a, b) => a.getTime() - b.getTime())[0]!;
      return { weekOf: weekOf.toISOString().slice(0, 10), ...t };
    }),
    listSettlements: (filter, page) => run(async (tx) =>
      (await tx.settlementBatch.findMany({
        where: settlementWhere(filter),
        orderBy: [{ weekOf: "desc" }, { batch: "desc" }],
        ...(page ? { take: Math.min(page.take, 200), skip: Math.max(page.skip, 0) } : {}),
      })).map(toSettlement),
    ),
    countSettlementViews: (filter) => run(async (tx) => {
      const counts = await Promise.all(SETTLEMENT_VIEWS.map((view) => tx.settlementBatch.count({ where: settlementWhere({ ...filter, view }) })));
      return Object.fromEntries(SETTLEMENT_VIEWS.map((v, i) => [v, counts[i]!])) as Record<SettlementView, number>;
    }),
    getSettlement: (batch) => run(async (tx) => {
      const b = await tx.settlementBatch.findFirst({
        where: { batch },
        include: { disputes: { include: { parcels: { orderBy: { deliveredAt: "desc" } } } } },
      });
      if (!b) return null;
      return { ...toSettlement(b), disputes: b.disputes.map((d) => toDispute({ ...d, batch: b })) };
    }),
    listDisputes: () => run(async (tx) =>
      (await tx.dispute.findMany({ where: { resolvedAt: null }, include: { batch: true, parcels: { orderBy: { deliveredAt: "desc" } } } })).map(toDispute),
    ),

    listCourierAccounts: () => run(async (tx) => {
      const rows = await tx.courierAccount.findMany();
      const order: CourierId[] = ["postex", "tcs", "leopards", "trax"];
      return order.map((courier): CourierAccountView => {
        const row = rows.find((r) => r.courier === courier);
        const labels = COURIER_FIELD_LABELS[courier];
        return {
          courier,
          connected: row?.connected ?? false,
          lastSyncedAt: iso(row?.lastSyncedAt),
          keyLabel: labels.key,
          // Only the last 4 characters ever leave the server.
          maskedKey: row?.keyLast4 ? maskSecret(row.keyLast4) : undefined,
          secondField: { label: labels.second, value: row?.secondValue ?? undefined, placeholder: labels.placeholder, mono: true },
          autoBook: row?.autoBook ?? false,
        };
      });
    }),
    listCityMappings: () => run(async (tx) =>
      (await tx.cityMapping.findMany({ orderBy: [{ auto: "desc" }, { input: "asc" }] })).map((m) => ({ id: m.id, input: m.input, mappedTo: m.mappedTo, auto: m.auto })),
    ),
    listCourierCities: async () => [...COURIER_CITIES],
    getCourierRules: async () => ({ ...AUTO_COURIER_BY_CITY }),
    listDomains: () => run(async (tx) =>
      (await tx.domain.findMany({ where: { tenantId: tenant.id }, orderBy: [{ kind: "asc" }, { host: "asc" }] })).map((d) => ({
        host: d.host, kind: d.kind, status: d.status, checkedAt: iso(d.checkedAt),
        record: d.kind === "custom" ? { type: "CNAME" as const, name: "@", value: STORES_CNAME_TARGET } : undefined,
      })),
    ),

    getHandover: () => run(async (tx) => {
      const today = startOfToday();
      const [handedOver, wrong, returned, last] = await Promise.all([
        tx.scanEvent.count({ where: { at: { gte: today }, result: "verified" } }),
        tx.scanEvent.count({ where: { at: { gte: today }, result: "wrong_courier" } }),
        tx.scanEvent.findMany({ where: { at: { gte: today }, result: "returned" }, select: { orderNumber: true } }),
        tx.scanEvent.findFirst({ where: { result: "verified" }, orderBy: { at: "desc" } }),
      ]);
      const courier: CourierId = last?.courier ?? "postex";
      const total = await tx.order.count({ where: { courier, status: { in: ["booked", "pending"] }, packed: true } });
      const returnedOrders = returned.length
        ? await findOrders(tx, { number: { in: returned.map((r) => r.orderNumber) } })
        : [];
      const lastOrder = last ? (await findOrders(tx, { number: last.orderNumber }))[0] : undefined;
      return {
        courier,
        scanned: Math.min(handedOver, Math.max(total, handedOver)),
        total: Math.max(total, handedOver),
        handedOver,
        wrongCourierCaught: wrong,
        codReversed: returnedOrders.reduce((s, o) => s + orderTotal(o), 0),
        lastVerified: lastOrder
          ? { orderNumber: lastOrder.number, customer: lastOrder.customerName, city: lastOrder.customerCity, cod: orderTotal(lastOrder) }
          : undefined,
      };
    }),
    listRecentScans: () => run(async (tx) =>
      (await tx.scanEvent.findMany({ orderBy: { at: "desc" }, take: 8 })).map((s) => ({
        id: s.id, at: s.at.toISOString(), orderNumber: s.orderNumber, result: s.result, courier: s.courier, expectedCourier: s.expectedCourier ?? undefined,
      })),
    ),

    getOnboarding: () => run(async (tx) => {
      const [products, connected, customDomains, flags] = await Promise.all([
        tx.product.count(),
        tx.courierAccount.findMany({ where: { connected: true }, select: { courier: true } }),
        tx.domain.count({ where: { tenantId: tenant.id, kind: "custom", status: "live" } }),
        tx.tenant.findUniqueOrThrow({ where: { id: tenant.id }, select: { themeEdits: true, testOrderPlaced: true } }),
      ]);
      return {
        products,
        themeName: "Classic",
        themeEdits: flags.themeEdits,
        connectedCouriers: connected.map((c) => c.courier),
        domainConnected: customDomains > 0,
        testOrderPlaced: flags.testOrderPlaced,
      };
    }),
    listCustomers: (filter = {}, page) => run(async (tx) => {
      const rows = await tx.$queryRaw<CustomerRow[]>`
        ${customersCte(filter.q)}
        SELECT * FROM c
        WHERE ${customerViewSql(filter.view ?? "all")}
        ORDER BY ${CUSTOMER_SORT_SQL[filter.sort ?? "recent"]}, phone
        LIMIT ${Math.min(page?.take ?? 500, 500)} OFFSET ${Math.max(page?.skip ?? 0, 0)}`;
      return rows.map(toCustomer);
    }),
    countCustomerViews: (filter = {}) => run(async (tx) => {
      const [r] = await tx.$queryRaw<Array<Record<CustomerView, number>>>`
        ${customersCte(filter.q)}
        SELECT COUNT(*)::int AS "all",
          COUNT(*) FILTER (WHERE risk = 'low')::int AS low,
          COUNT(*) FILTER (WHERE risk = 'watch')::int AS watch,
          COUNT(*) FILTER (WHERE risk = 'high')::int AS high,
          COUNT(*) FILTER (WHERE blocked)::int AS blocked
        FROM c`;
      return r ?? { all: 0, low: 0, watch: 0, high: 0, blocked: 0 };
    }),
    getCustomer: (raw) => run(async (tx): Promise<CustomerDetail | null> => {
      const phone = normalisePkMobile(raw) ?? raw.trim();
      const [row] = await tx.$queryRaw<CustomerRow[]>`${customersCte(null, phone)} SELECT * FROM c`;
      const profile = await tx.customerProfile.findFirst({ where: { phone } });
      if (!row && !profile) return null;
      const orders = row
        ? await tx.order.findMany({ where: { customerPhone: phone }, orderBy: { placedAt: "desc" }, select: { customerAddress: true, customerCity: true, placedAt: true }, take: 200 })
        : [];
      const addresses = new Map<string, { address: string; city: string; lastUsed: string }>();
      for (const o of orders) {
        const key = `${o.customerAddress.trim().toLowerCase()}|${o.customerCity.toLowerCase()}`;
        if (!addresses.has(key)) addresses.set(key, { address: o.customerAddress, city: o.customerCity, lastUsed: o.placedAt.toISOString() });
      }
      const base: CustomerSummary = row
        ? toCustomer(row)
        : { phone, name: "Customer", city: "", orders: 0, delivered: 0, returned: 0, failed: 0, spent: 0, lastOrderAt: profile!.updatedAt.toISOString(), lastOrderNumber: 0, risk: "low", blocked: profile?.blocked };
      return {
        ...base,
        blocked: profile?.blocked ?? false,
        note: profile?.note ?? undefined,
        blockReason: profile?.blockReason ?? undefined,
        blockedBy: profile?.blockedBy ?? undefined,
        blockedAt: iso(profile?.blockedAt),
        addresses: [...addresses.values()].slice(0, 10),
      };
    }),
    listStorePages: () => run(async (tx) =>
      (await tx.storePage.findMany({ orderBy: [{ kind: "desc" }, { title: "asc" }] })).map((p) => ({
        id: p.id, slug: p.slug, title: p.title,
        kind: p.kind === "content" || p.kind === "template" ? p.kind : ("home" as const),
        visible: p.visible, menu: (["header", "footer"].includes(p.menu) ? p.menu : "none") as "none" | "header" | "footer",
        savedAt: p.savedAt.toISOString(),
        unpublished: !p.publishedBlocks || JSON.stringify(p.blocks) !== JSON.stringify(p.publishedBlocks),
      })),
    ),
    getContentPage: (id) => run(async (tx) => {
      const p = await tx.storePage.findFirst({ where: { id, kind: "content" } });
      if (!p) return null;
      const blocks = fromJson<Array<{ type: string; body?: string }>>(p.blocks) ?? [];
      const block = blocks.find((b) => b.type === "richtext");
      return {
        id: p.id, slug: p.slug, title: p.title, body: block?.body ?? "", visible: p.visible,
        customized: blocks.length > 1 || (blocks.length === 1 && blocks[0]!.type !== "richtext"),
        menu: (["header", "footer"].includes(p.menu) ? p.menu : "none") as "none" | "header" | "footer",
        seoDescription: p.seoDescription,
      };
    }),
    getStorePage: (slug) => run(async (tx) => {
      const p = await tx.storePage.findUnique({ where: { tenantId_slug: { tenantId: tenant.id, slug } } });
      return p ? toStorePage(p) : null;
    }),
  };
}

export function toStorePage(p: { slug: string; title: string; blocks: unknown; savedAt: Date; publishedAt: Date | null }): StorePage {
  return {
    slug: p.slug, title: p.title, blocks: p.blocks as Block[], savedAt: p.savedAt.toISOString(),
    publishedAt: iso(p.publishedAt),
  };
}
