import { createAdapter, CourierError, type CourierAdapter, type CourierId, type NormalizedEvent } from "@crackastore/couriers";
import { prisma, withTenant, type PrismaClient, type Tx } from "@crackastore/db";
import { decryptSecret } from "@crackastore/db/crypto";

/** Shipments the worker still polls; terminal states are left alone. */
const ACTIVE = ["booked", "picked_up", "in_transit", "out_for_delivery", "attempt_failed"] as const;

const TITLES: Record<NormalizedEvent["status"], (courier: string) => string> = {
  booked: (c) => `Booked with ${c}`,
  picked_up: (c) => `Picked up by ${c}`,
  in_transit: () => "In transit",
  out_for_delivery: () => "Out for delivery",
  delivered: () => "Delivered",
  attempt_failed: () => "Delivery attempt failed",
  returned: () => "Returned to you",
};

export interface SyncDeps {
  client?: PrismaClient;
  adapterFor?: (courier: CourierId) => CourierAdapter;
  now?: () => Date;
  /** Limit the run to these stores (tests, targeted re-syncs). */
  tenantIds?: string[];
}

export interface SyncReport {
  tenants: number;
  checked: number;
  updated: number;
  errors: Array<{ tenantId: string; order: number; error: string }>;
}

/** Collapse consecutive events with the same status (couriers repeat "in transit"), keeping the latest. */
function milestones(events: NormalizedEvent[]) {
  return events.filter((e, i) => i === events.length - 1 || e.status !== events[i + 1]!.status);
}

async function syncOrder(
  tx: Tx,
  tenantId: string,
  order: { id: string; number: number; courier: CourierId; trackingNo: string; status: string },
  adapter: CourierAdapter,
  creds: { apiKey: string; account?: string },
  courierName: string,
): Promise<boolean> {
  const events = milestones(await adapter.track(order.trackingNo, creds));
  const latest = events.at(-1);
  if (!latest) return false;

  const existing = await tx.shipmentEvent.findMany({ where: { orderId: order.id }, orderBy: { position: "asc" } });
  // Keep what happened before the courier took over (order placed, packed).
  const handIdx = existing.findIndex((e) => e.title.startsWith("Handed to") || e.title.startsWith("Booked with"));
  const before = handIdx === -1 ? existing.filter((e) => e.status === "done") : existing.slice(0, handIdx);
  const already = existing.filter((e) => e.at).length - before.length;
  const changed = latest.status !== order.status || events.length !== already;
  if (!changed) return false;

  const terminal = latest.status === "delivered" || latest.status === "returned";
  const upcoming: Array<{ title: string; status: "upcoming" }> = terminal
    ? []
    : latest.status === "out_for_delivery" || latest.status === "attempt_failed"
      ? [{ title: "Delivered", status: "upcoming" }]
      : [{ title: "Out for delivery", status: "upcoming" }, { title: "Delivered", status: "upcoming" }];

  await tx.shipmentEvent.deleteMany({ where: { orderId: order.id, id: { notIn: before.map((e) => e.id) } } });
  let position = before.length;
  await tx.shipmentEvent.createMany({
    data: [
      ...events.map((e, i) => ({
        tenantId, orderId: order.id, position: position++, title: TITLES[e.status](courierName), at: e.at,
        note: e.location ?? (e.rider ? `Rider ${e.rider.name}` : null),
        status: (i === events.length - 1 && !terminal ? "current" : "done") as "current" | "done",
      })),
      ...upcoming.map((u) => ({ tenantId, orderId: order.id, position: position++, title: u.title, status: u.status })),
    ],
  });

  const rider = [...events].reverse().find((e) => e.rider)?.rider;
  await tx.order.update({
    where: { id: order.id },
    data: {
      status: latest.status,
      ...(rider ? { riderName: rider.name, riderPhoneMasked: rider.phoneMasked } : {}),
    },
  });
  return true;
}

/** Poll every active shipment for every store. Safe to run concurrently with the app. */
export async function syncCouriers(deps: SyncDeps = {}): Promise<SyncReport> {
  const client = deps.client ?? prisma();
  const adapterFor = deps.adapterFor ?? ((c: CourierId) => createAdapter(c));
  const now = deps.now ?? (() => new Date());
  const report: SyncReport = { tenants: 0, checked: 0, updated: 0, errors: [] };

  const tenants = await client.tenant.findMany({ where: deps.tenantIds ? { id: { in: deps.tenantIds } } : undefined, select: { id: true } });
  for (const { id: tenantId } of tenants) {
    report.tenants++;
    await withTenant(
      tenantId,
      async (tx) => {
        const accounts = await tx.courierAccount.findMany({ where: { connected: true, keyCiphertext: { not: null } } });
        const orders = await tx.order.findMany({
          where: { status: { in: [...ACTIVE] }, trackingNo: { not: null }, courier: { in: accounts.map((a) => a.courier) } },
          select: { id: true, number: true, courier: true, trackingNo: true, status: true },
        });
        for (const o of orders) {
          const account = accounts.find((a) => a.courier === o.courier)!;
          const adapter = adapterFor(o.courier!);
          report.checked++;
          try {
            const creds = { apiKey: decryptSecret(account.keyCiphertext!), account: account.secondValue ?? undefined };
            if (await syncOrder(tx, tenantId, { ...o, courier: o.courier!, trackingNo: o.trackingNo! }, adapter, creds, adapter.name)) report.updated++;
          } catch (e) {
            report.errors.push({ tenantId, order: o.number, error: e instanceof CourierError ? e.message : String(e) });
          }
        }
        if (accounts.length) await tx.courierAccount.updateMany({ where: { connected: true }, data: { lastSyncedAt: now() } });
      },
      client,
    );
  }
  return report;
}
