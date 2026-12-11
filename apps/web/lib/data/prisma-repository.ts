import { isWaitingNote } from "../domains/status";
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
import {
  AUTO_COURIER_BY_CITY,
  COURIER_CITIES,
  findOrders,
  fromJson,
  getCodSummaryTx,
  getCustomerTx,
  getDashboardTx,
  getOrderByNumberTx,
  iso,
  listDisputesTx,
  listOrdersTx,
  listReadyToShipTx,
  normalisePkMobile,
  orderTotal,
  startOfToday,
  toOrder,
} from "@crackastore/store";
import type { CourierId } from "@crackastore/ui";
import type { Block, StorePage } from "../storefront/blocks";
import { STORES_CNAME_TARGET } from "../config";
import { planFor } from "../plans";
import { COURIER_FIELD_LABELS } from "./couriers";
import { orderWhere, viewWhere } from "../orders/filter";
import { ORDER_VIEWS, type OrderView } from "../orders/status";
import type { Repository } from "./repository";
import type {
  CourierAccountView,
  CustomerSort,
  CustomerSummary,
  CustomerView,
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

export { toOrder };

/** Repository backed by Postgres. Every query runs under RLS for `tenant`. */
export function createPrismaRepository(tenant: Tenant): Repository {
  const run = <T>(fn: (tx: Tx) => Promise<T>) => withTenant(tenant.id, fn);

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
        select: {
          qty: true,
          variant: true,
          order: {
            select: {
              number: true,
              placedAt: true,
              customerName: true,
              status: true,
              packed: true,
              confirmationStatus: true,
            },
          },
        },
      });
      return lines.map((l) => ({
        number: l.order.number, placedAt: l.order.placedAt.toISOString(), customer: l.order.customerName,
        qty: l.qty, variant: l.variant, status: l.order.status, packed: l.order.packed,
        confirmationStatus: l.order.confirmationStatus,
      }));
    }),
    getProductBySlug: (slug) => run(async (tx) => {
      const p = await tx.product.findUnique({ where: { tenantId_slug: { tenantId: tenant.id, slug } } });
      return p ? toProduct(p) : null;
    }),

    listOrders: (filter, page) => run(async (tx) => listOrdersTx(tx, filter, page) as Promise<Order[]>),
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
    getOrderByNumber: (number) => run(async (tx) => getOrderByNumberTx(tx, number) as Promise<Order | null>),
    getOrderByPublicId: (id) => run(async (tx) => {
      const [o] = await findOrders(tx, { id });
      return o ? (toOrder(o) as Order) : null;
    }),
    listReadyToShip: () => run(async (tx) => listReadyToShipTx(tx) as Promise<Order[]>),

    getDashboard: () => run(async (tx) => {
      const plan = planFor(tenant.plan.name);
      return getDashboardTx(tx, {
        planName: tenant.plan.name,
        ordersUsed: tenant.plan.ordersUsed,
        ordersPerMonth: plan.ordersPerMonth,
      });
    }),

    getCodSummary: () => run((tx) => getCodSummaryTx(tx)),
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
    listDisputes: () => run((tx) => listDisputesTx(tx)),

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
        host: d.host, kind: d.kind, status: d.status, checkedAt: iso(d.checkedAt), setupError: d.provisionError ?? undefined, setupWaiting: isWaitingNote(d.provisionError),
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
    getCustomer: (raw) => run((tx) => getCustomerTx(tx, raw)),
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
