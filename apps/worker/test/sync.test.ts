import { createAdapter, sandboxTransport, type CourierId } from "@crackastore/couriers";
import { createPrisma } from "@crackastore/db";
import { encryptSecret } from "@crackastore/db/crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { syncCouriers } from "../src/sync";

const owner = createPrisma(process.env.MIGRATE_DATABASE_URL!);
const app = createPrisma(process.env.DATABASE_URL!);

let t = Date.UTC(2026, 11, 1, 6);
const now = () => new Date(t);
const adapterFor = (c: CourierId) => createAdapter(c, sandboxTransport(c, now));

let tenantId = "";
let orderId = "";

beforeAll(async () => {
  const theme = { primary: "#111111", background: "#FFFFFF", accent: "#222222", secondary: "#333333", onPrimary: "#FFFFFF" };
  tenantId = (await owner.tenant.create({ data: { slug: `sync-${Date.now().toString(36)}`, name: "Sync", brand: "S", theme } })).id;
  await owner.courierAccount.create({
    data: { tenantId, courier: "postex", connected: true, keyCiphertext: encryptSecret("sandbox-key-1234"), keyLast4: "1234" },
  });
  // Find a tracking number the sandbox delivers (skips the ~1/12 failure path).
  let trackingNo = "";
  for (let i = 0; i < 50; i++) {
    const { trackingNo: tn } = await adapterFor("postex").book(
      { orderRef: `s${i}`, codAmount: 100, weightGrams: 500, pieces: 1, customer: { name: "A", phone: "+92 300 1234567", address: "x", city: "Lahore" } },
      { apiKey: "sandbox-key-1234" },
    );
    t += 31 * 3_600_000;
    const ev = await adapterFor("postex").track(tn, { apiKey: "k" });
    t -= 31 * 3_600_000;
    if (ev.at(-1)?.status === "delivered") {
      trackingNo = tn;
      break;
    }
  }
  const order = await owner.order.create({
    data: {
      tenantId, number: 1, customerName: "A", customerPhone: "+92 300 1234567", customerCity: "Lahore", customerAddress: "x",
      cityInput: "Lahore", cityMatch: "Lahore", deliveryFee: 0, courier: "postex", status: "booked", trackingNo, packed: true,
      events: { create: [{ tenantId, position: 0, title: "Order placed", at: now(), status: "done" }] },
    },
  });
  orderId = order.id;
});

afterAll(async () => {
  await owner.shipmentEvent.deleteMany({ where: { tenantId } });
  await owner.order.deleteMany({ where: { tenantId } });
  await owner.courierAccount.deleteMany({ where: { tenantId } });
  await owner.tenant.delete({ where: { id: tenantId } });
  await owner.$disconnect();
  await app.$disconnect();
});

const orderNow = () => owner.order.findUniqueOrThrow({ where: { id: orderId }, include: { events: { orderBy: { position: "asc" } } } });

describe("courier sync", () => {
  it("moves the order along as the courier reports progress", async () => {
    t += 5 * 3_600_000;
    await syncCouriers({ client: app, adapterFor, now, tenantIds: [tenantId] });
    expect((await orderNow()).status).toBe("picked_up");

    t += 22 * 3_600_000;
    await syncCouriers({ client: app, adapterFor, now, tenantIds: [tenantId] });
    const out = await orderNow();
    expect(out.status).toBe("out_for_delivery");
    expect(out.riderName).toBe("Kamran");
    // Pre-courier history is kept, and exactly one step is current.
    expect(out.events[0]!.title).toBe("Order placed");
    expect(out.events.filter((e) => e.status === "current")).toHaveLength(1);
    expect(out.events.at(-1)).toMatchObject({ title: "Delivered", status: "upcoming" });
  });

  it("marks delivery and stops polling finished parcels", async () => {
    t += 10 * 3_600_000;
    await syncCouriers({ client: app, adapterFor, now, tenantIds: [tenantId] });
    const done = await orderNow();
    expect(done.status).toBe("delivered");
    expect(done.events.some((e) => e.status === "upcoming" || e.status === "current")).toBe(false);

    const report = await syncCouriers({ client: app, adapterFor, now, tenantIds: [tenantId] });
    expect(report.errors).toEqual([]);
    const sync = await owner.courierAccount.findFirstOrThrow({ where: { tenantId } });
    expect(sync.lastSyncedAt?.getTime()).toBe(t);
  });

  it("is idempotent when nothing changed", async () => {
    const before = await orderNow();
    await syncCouriers({ client: app, adapterFor, now, tenantIds: [tenantId] });
    const after = await orderNow();
    expect(after.events.map((e) => e.id)).toEqual(before.events.map((e) => e.id));
  });
});
