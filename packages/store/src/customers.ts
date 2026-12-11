import { Prisma, withTenant, type Tx } from "@crackastore/db";
import { normalisePkMobile } from "./phone";
import { iso } from "./time";
import type { CustomerDetail, CustomerSummary } from "./types";

type CustomerRow = {
  phone: string;
  name: string;
  city: string;
  orders: number;
  delivered: number;
  returned: number;
  failed: number;
  spent: bigint | number;
  last_at: Date;
  first_at: Date;
  last_number: number;
  risk: CustomerSummary["risk"];
  blocked: boolean;
};

const toCustomer = (r: CustomerRow): CustomerSummary => ({
  phone: r.phone,
  name: r.name,
  city: r.city,
  orders: r.orders,
  delivered: r.delivered,
  returned: r.returned,
  failed: r.failed,
  spent: Number(r.spent),
  lastOrderAt: r.last_at.toISOString(),
  firstOrderAt: r.first_at.toISOString(),
  lastOrderNumber: r.last_number,
  risk: r.risk,
  blocked: r.blocked,
});

/**
 * One row per customer phone across non-cancelled orders, with return risk
 * and the block flag. Runs inside withTenant, so RLS limits it to one store.
 */
function customersCte(q?: string | null, exactPhone?: string): Prisma.Sql {
  const search = (q ?? "").trim().slice(0, 100);
  const phone = exactPhone ?? (search ? normalisePkMobile(search) : null);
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

export async function getCustomerTx(tx: Tx, raw: string): Promise<CustomerDetail | null> {
  const phone = normalisePkMobile(raw) ?? raw.trim();
  const [row] = await tx.$queryRaw<CustomerRow[]>`${customersCte(null, phone)} SELECT * FROM c`;
  const profile = await tx.customerProfile.findFirst({ where: { phone } });
  if (!row && !profile) return null;
  const orders = row
    ? await tx.order.findMany({
        where: { customerPhone: phone },
        orderBy: { placedAt: "desc" },
        select: { customerAddress: true, customerCity: true, placedAt: true },
        take: 200,
      })
    : [];
  const addresses = new Map<string, { address: string; city: string; lastUsed: string }>();
  for (const o of orders) {
    const key = `${o.customerAddress.trim().toLowerCase()}|${o.customerCity.toLowerCase()}`;
    if (!addresses.has(key)) {
      addresses.set(key, {
        address: o.customerAddress,
        city: o.customerCity,
        lastUsed: o.placedAt.toISOString(),
      });
    }
  }
  const base: CustomerSummary = row
    ? toCustomer(row)
    : {
        phone,
        name: "Customer",
        city: "",
        orders: 0,
        delivered: 0,
        returned: 0,
        failed: 0,
        spent: 0,
        lastOrderAt: profile!.updatedAt.toISOString(),
        lastOrderNumber: 0,
        risk: "low",
        blocked: profile?.blocked,
      };
  return {
    ...base,
    blocked: profile?.blocked ?? false,
    note: profile?.note ?? undefined,
    blockReason: profile?.blockReason ?? undefined,
    blockedBy: profile?.blockedBy ?? undefined,
    blockedAt: iso(profile?.blockedAt),
    addresses: [...addresses.values()].slice(0, 10),
  };
}

export async function getCustomer(tenantId: string, phone: string): Promise<CustomerDetail | null> {
  return withTenant(tenantId, (tx) => getCustomerTx(tx, phone));
}
