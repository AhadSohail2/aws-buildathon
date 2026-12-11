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
let sessionA = "";
let sessionB = "";
let toolCallB = "";

const theme = { primary: "#111111", background: "#FFFFFF", accent: "#222222", secondary: "#333333", onPrimary: "#FFFFFF" };

beforeAll(async () => {
  const suffix = Date.now().toString(36);
  storeA = (await owner.tenant.create({ data: { slug: `rls-a-${suffix}`, name: "A", brand: "A", theme } })).id;
  storeB = (await owner.tenant.create({ data: { slug: `rls-b-${suffix}`, name: "B", brand: "B", theme } })).id;
  await owner.product.create({ data: { tenantId: storeA, slug: "a", name: "A product", sku: "A-1", price: 100, art: {} } });
  productB = (await owner.product.create({ data: { tenantId: storeB, slug: "b", name: "B secret", sku: "B-1", price: 100, art: {} } })).id;
  await owner.orderLabel.create({ data: { tenantId: storeA, name: "VIP" } });
  labelB = (await owner.orderLabel.create({ data: { tenantId: storeB, name: "B secret label" } })).id;

  const instanceA = await owner.whatsAppInstance.create({
    data: {
      tenantId: storeA,
      instanceName: `store-rls-a-${suffix}`,
      adminPhone: "923000000001",
    },
  });
  const instanceB = await owner.whatsAppInstance.create({
    data: {
      tenantId: storeB,
      instanceName: `store-rls-b-${suffix}`,
      adminPhone: "923000000002",
    },
  });
  sessionA = (
    await owner.chatSession.create({
      data: {
        tenantId: storeA,
        instanceId: instanceA.id,
        remoteJid: "923000000001@s.whatsapp.net",
        phone: "923000000001",
        participantRole: "admin",
      },
    })
  ).id;
  sessionB = (
    await owner.chatSession.create({
      data: {
        tenantId: storeB,
        instanceId: instanceB.id,
        remoteJid: "923000000002@s.whatsapp.net",
        phone: "923000000002",
        participantRole: "admin",
      },
    })
  ).id;
  await owner.agentToolCall.create({
    data: {
      tenantId: storeA,
      sessionId: sessionA,
      actorPhone: "923000000001",
      toolName: "get_dashboard",
      arguments: {},
      result: { ok: true },
    },
  });
  toolCallB = (
    await owner.agentToolCall.create({
      data: {
        tenantId: storeB,
        sessionId: sessionB,
        actorPhone: "923000000002",
        toolName: "list_orders",
        arguments: { limit: 5 },
        result: { ok: true },
      },
    })
  ).id;
});

afterAll(async () => {
  await owner.agentToolCall.deleteMany({ where: { tenantId: { in: [storeA, storeB] } } });
  await owner.agentPendingAction.deleteMany({ where: { tenantId: { in: [storeA, storeB] } } });
  await owner.agentTurn.deleteMany({ where: { tenantId: { in: [storeA, storeB] } } });
  await owner.chatSession.deleteMany({ where: { tenantId: { in: [storeA, storeB] } } });
  await owner.whatsAppInstance.deleteMany({ where: { tenantId: { in: [storeA, storeB] } } });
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

  it("keeps agent tool calls per store", async () => {
    const rows = await withTenant(storeA, (tx) => tx.agentToolCall.findMany(), app);
    expect(rows.map((r) => r.toolName)).toEqual(["get_dashboard"]);
    expect(await withTenant(storeA, (tx) => tx.agentToolCall.findUnique({ where: { id: toolCallB } }), app)).toBeNull();
    await expect(
      withTenant(
        storeA,
        (tx) =>
          tx.agentToolCall.create({
            data: {
              tenantId: storeB,
              sessionId: sessionB,
              actorPhone: "923000000002",
              toolName: "leak",
              arguments: {},
            },
          }),
        app,
      ),
    ).rejects.toThrow();
  });

  it("keeps pending agent actions per store", async () => {
    await withTenant(
      storeA,
      (tx) =>
        tx.agentPendingAction.create({
          data: {
            tenantId: storeA,
            sessionId: sessionA,
            actorPhone: "923000000001",
            toolName: "confirm_and_pack",
            arguments: { orderNumber: 1001 },
            summary: "Pack #1001",
            expiresAt: new Date(Date.now() + 600_000),
          },
        }),
      app,
    );
    const mine = await withTenant(storeA, (tx) => tx.agentPendingAction.findMany(), app);
    expect(mine).toHaveLength(1);
    expect(await withTenant(storeB, (tx) => tx.agentPendingAction.findMany(), app)).toEqual([]);
  });
});
