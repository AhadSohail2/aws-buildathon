/**
 * Brief, step 7: ledger totals must equal the sum of the underlying rows.
 * Runs against the real database through the RLS-bound repository.
 */
import { createPrisma } from "@crackastore/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaRepository } from "@/lib/data/prisma-repository";
import type { Tenant } from "@/lib/data/types";

const owner = createPrisma(process.env.MIGRATE_DATABASE_URL!);
let tenant: Tenant;

const batches = [
  { courier: "postex" as const, batch: "T-1", expected: 16_890_000, collected: 13_470_000, remitted: 10_470_000, parcels: 52, status: "scheduled" as const },
  { courier: "tcs" as const, batch: "T-2", expected: 21_240_000, collected: 10_710_000, remitted: 8_710_000, parcels: 60, status: "mismatch" as const },
  { courier: "leopards" as const, batch: "T-3", expected: 10_100_000, collected: 9_320_000, remitted: 7_880_000, parcels: 35, status: "scheduled" as const },
  // Paid batches are history and must not count towards what's owed now.
  { courier: "postex" as const, batch: "T-0", expected: 5_000_000, collected: 5_000_000, remitted: 5_000_000, parcels: 10, status: "paid" as const },
];
const shortParcels = [920_000, 640_000, 280_000];

beforeAll(async () => {
  const theme = { primary: "#111111", background: "#FFFFFF", accent: "#222222", secondary: "#333333", onPrimary: "#FFFFFF" };
  const t = await owner.tenant.create({ data: { slug: `ledger-${Date.now().toString(36)}`, name: "Ledger", brand: "L", theme } });
  tenant = {
    id: t.id, slug: t.slug, name: t.name, host: "ledger.test", brand: "L", theme,
    plan: { name: "x", ordersUsed: 0, ordersLimit: 1 }, delivery: { fee: 0, freeOver: 0 },
    settings: { whatsapp: null, currency: "PKR", language: "en", minOrder: 0, codLimit: 1, notifyNewOrder: false, notifyDailySummary: false },
  };
  const weekOf = new Date();
  for (const b of batches) await owner.settlementBatch.create({ data: { ...b, tenantId: t.id, weekOf } });
  const tcs = await owner.settlementBatch.findFirstOrThrow({ where: { tenantId: t.id, batch: "T-2" } });
  await owner.dispute.create({
    data: {
      tenantId: t.id, batchId: tcs.id,
      parcels: { create: shortParcels.map((amount, i) => ({ tenantId: t.id, orderNumber: i + 1, deliveredAt: new Date(), amount })) },
    },
  });
});

afterAll(async () => {
  const where = { tenantId: tenant.id };
  await owner.disputeParcel.deleteMany({ where });
  await owner.dispute.deleteMany({ where });
  await owner.settlementBatch.deleteMany({ where });
  await owner.tenant.delete({ where: { id: tenant.id } });
  await owner.$disconnect();
});

describe("COD ledger", () => {
  it("totals equal the sum of open settlement rows", async () => {
    const summary = await createPrismaRepository(tenant).getCodSummary();
    const open = batches.filter((b) => b.status !== "paid");
    const sum = (k: "expected" | "collected" | "remitted" | "parcels") => open.reduce((s, b) => s + b[k], 0);
    const short = shortParcels.reduce((a, b) => a + b, 0);

    expect(summary).not.toBeNull();
    expect(summary!.expected).toBe(sum("expected"));
    expect(summary!.remitted).toBe(sum("remitted"));
    expect(summary!.heldByCouriers).toBe(sum("collected") - sum("remitted"));
    expect(summary!.short).toBe(short);
    expect(summary!.parcels).toBe(sum("parcels"));
    expect(summary!.courierCount).toBe(3);
  });

  it("every rupee is accounted for exactly once", async () => {
    const s = (await createPrismaRepository(tenant).getCodSummary())!;
    expect(s.remitted + s.heldByCouriers + s.withCustomers + s.short).toBe(s.expected);
  });

  it("dashboard COD waiting is what's expected minus what's been paid out", async () => {
    const repo = createPrismaRepository(tenant);
    const [dash, s] = await Promise.all([repo.getDashboard(), repo.getCodSummary()]);
    expect(dash.codWaiting).toBe(s!.expected - s!.remitted);
  });
});
