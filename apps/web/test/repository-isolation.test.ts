/** A store's repository never returns another store's rows, even given their ids. */
import { createPrisma } from "@crackastore/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaRepository } from "@/lib/data/prisma-repository";
import type { Tenant } from "@/lib/data/types";

const owner = createPrisma(process.env.MIGRATE_DATABASE_URL!);
const theme = { primary: "#111111", background: "#FFFFFF", accent: "#222222", secondary: "#333333", onPrimary: "#FFFFFF" };
const asTenant = (id: string, slug: string): Tenant => ({
  id, slug, name: slug, host: `${slug}.test`, brand: slug, theme,
  plan: { name: "x", ordersUsed: 0, ordersLimit: 1 }, delivery: { fee: 0, freeOver: 0 },
  settings: { whatsapp: null, currency: "PKR", language: "en", minOrder: 0, codLimit: 1, notifyNewOrder: false, notifyDailySummary: false },
});

let a: Tenant;
let b: Tenant;
let bOrderId = "";

beforeAll(async () => {
  const s = Date.now().toString(36);
  const ta = await owner.tenant.create({ data: { slug: `iso-a-${s}`, name: "A", brand: "A", theme } });
  const tb = await owner.tenant.create({ data: { slug: `iso-b-${s}`, name: "B", brand: "B", theme } });
  a = asTenant(ta.id, ta.slug);
  b = asTenant(tb.id, tb.slug);
  await owner.product.create({ data: { tenantId: b.id, slug: "secret", name: "B secret", sku: "B-1", price: 100, art: {} } });
  bOrderId = (
    await owner.order.create({
      data: {
        tenantId: b.id, number: 7, customerName: "B buyer", customerPhone: "+92 300 0000001", customerCity: "Lahore",
        customerAddress: "x", cityInput: "Lahore", deliveryFee: 0,
      },
    })
  ).id;
});

afterAll(async () => {
  await owner.order.deleteMany({ where: { tenantId: { in: [a.id, b.id] } } });
  await owner.product.deleteMany({ where: { tenantId: { in: [a.id, b.id] } } });
  await owner.tenant.deleteMany({ where: { id: { in: [a.id, b.id] } } });
  await owner.$disconnect();
});

describe("repository isolation", () => {
  it("A cannot read B's order by its public tracking id", async () => {
    expect(await createPrismaRepository(a).getOrderByPublicId(bOrderId)).toBeNull();
    expect(await createPrismaRepository(b).getOrderByPublicId(bOrderId)).not.toBeNull();
  });

  it("A cannot read B's order by number, nor see B's products or customers", async () => {
    const repo = createPrismaRepository(a);
    expect(await repo.getOrderByNumber(7)).toBeNull();
    expect(await repo.getProductBySlug("secret")).toBeNull();
    expect(await repo.listProducts()).toEqual([]);
    expect(await repo.listCustomers()).toEqual([]);
  });
});
