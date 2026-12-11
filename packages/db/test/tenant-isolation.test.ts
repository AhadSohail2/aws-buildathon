/**
 * Row-level security is the last line of defence against tenant data leaks.
 * These tests use the real app role (DATABASE_URL), not the owner.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrisma, withTenant } from "../src/client";

const owner = createPrisma(process.env.MIGRATE_DATABASE_URL!);
const app = createPrisma(process.env.DATABASE_URL!);

let storeA = "";
let storeB = "";
let productB = "";
let labelB = "";

const theme = { primary: "#111111", background: "#FFFFFF", accent: "#222222", secondary: "#333333", onPrimary: "#FFFFFF" };

beforeAll(async () => {
  const suffix = Date.now().toString(36);
  storeA = (await owner.tenant.create({ data: { slug: `rls-a-${suffix}`, name: "A", brand: "A", theme } })).id;
  storeB = (await owner.tenant.create({ data: { slug: `rls-b-${suffix}`, name: "B", brand: "B", theme } })).id;
  await owner.product.create({ data: { tenantId: storeA, slug: "a", name: "A product", sku: "A-1", price: 100, art: {} } });
  productB = (await owner.product.create({ data: { tenantId: storeB, slug: "b", name: "B secret", sku: "B-1", price: 100, art: {} } })).id;
  await owner.orderLabel.create({ data: { tenantId: storeA, name: "VIP" } });
  labelB = (await owner.orderLabel.create({ data: { tenantId: storeB, name: "B secret label" } })).id;
});

afterAll(async () => {
  await owner.product.deleteMany({ where: { tenantId: { in: [storeA, storeB] } } });
  await owner.tenant.deleteMany({ where: { id: { in: [storeA, storeB] } } });
  await owner.$disconnect();
  await app.$disconnect();
});

describe("row-level security", () => {
  it("returns only the current tenant's rows", async () => {
    const rows = await withTenant(storeA, (tx) => tx.product.findMany(), app);
    expect(rows.map((r) => r.tenantId)).toEqual([storeA]);
  });

  it("returns nothing for a forged tenantId filter", async () => {
    const rows = await withTenant(storeA, (tx) => tx.product.findMany({ where: { tenantId: storeB } }), app);
    expect(rows).toEqual([]);
  });

  it("cannot read another tenant's row by its id", async () => {
    const row = await withTenant(storeA, (tx) => tx.product.findUnique({ where: { id: productB } }), app);
    expect(row).toBeNull();
  });

  it("returns nothing when no tenant is set", async () => {
    const rows = await app.product.findMany({ where: { tenantId: { in: [storeA, storeB] } } });
    expect(rows).toEqual([]);
  });

  it("rejects inserting rows for another tenant", async () => {
    await expect(
      withTenant(storeA, (tx) => tx.product.create({ data: { tenantId: storeB, slug: "x", name: "x", sku: "X-1", price: 1, art: {} } }), app),
    ).rejects.toThrow();
  });

  it("cannot update or delete another tenant's rows", async () => {
    const updated = await withTenant(storeA, (tx) => tx.product.updateMany({ where: { id: productB }, data: { name: "pwned" } }), app);
    const deleted = await withTenant(storeA, (tx) => tx.product.deleteMany({ where: { id: productB } }), app);
    expect(updated.count).toBe(0);
    expect(deleted.count).toBe(0);
    const still = await owner.product.findUniqueOrThrow({ where: { id: productB } });
    expect(still.name).toBe("B secret");
  });

  it("does not leak the tenant setting to the next transaction", async () => {
    await withTenant(storeA, (tx) => tx.product.findMany(), app);
    const rows = await app.product.findMany();
    expect(rows).toEqual([]);
  });

  it("keeps order labels per store", async () => {
    const rows = await withTenant(storeA, (tx) => tx.orderLabel.findMany(), app);
    expect(rows.map((r) => r.name)).toEqual(["VIP"]);
    expect(await withTenant(storeA, (tx) => tx.orderLabel.findUnique({ where: { id: labelB } }), app)).toBeNull();
    await expect(withTenant(storeA, (tx) => tx.orderLabel.create({ data: { tenantId: storeB, name: "x" } }), app)).rejects.toThrow();
  });
});
