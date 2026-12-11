/**
 * DEV SEED — two demo stores mirroring the made-up Figma sample data, so the
 * screens can be compared with the designs. Never run against production.
 *
 * Runs as the table owner (MIGRATE_DATABASE_URL). Idempotent: it deletes and
 * recreates only the demo tenants and the demo user.
 */
import "@crackastore/env/load";
import { sandboxTransport, type CourierId } from "@crackastore/couriers";
import { hashPassword } from "better-auth/crypto";
import { createPrisma } from "../src/client";
import { encryptSecret } from "../src/crypto";
import type { Courier, ParcelStatus, Prisma } from "../src/generated/client";
import { homePage, zariHomePage } from "./seed-pages";

if (process.env.NODE_ENV === "production") throw new Error("Refusing to run the dev seed in production");
const url = process.env.MIGRATE_DATABASE_URL;
if (!url) throw new Error("MIGRATE_DATABASE_URL is not set");
const db = createPrisma(url);

export const DEMO_EMAIL = "demo@crackastore.com";
export const DEMO_PASSWORD = "crackastore-demo-1";

const rs = (rupees: number) => rupees * 100;
const now = new Date();
const minutes = (m: number) => new Date(now.getTime() + m * 60_000);
const hours = (h: number) => minutes(h * 60);
const days = (d: number) => hours(d * 24);

const cream = "#DAD7C8";
const art = (base: string, stripe: string) => ({ base, stripe });
const teal = art("#2D6A6A", cream);
const brick = art("#9C3D2A", "#E2A93B");
const mustard = art("#E2A93B", "#9C3D2A");
const olive = art("#4B5E3A", cream);


async function reset(slugs: string[]) {
  const existing = await db.tenant.findMany({ where: { slug: { in: slugs } }, select: { id: true } });
  const ids = existing.map((t) => t.id);
  if (ids.length) {
    // Children before parents (no FKs to tenants on tenant data; RLS scopes it instead).
    const where = { tenantId: { in: ids } };
    await db.cartLine.deleteMany({ where });
    await db.cart.deleteMany({ where });
    await db.storePage.deleteMany({ where });
    await db.scanEvent.deleteMany({ where });
    await db.disputeParcel.deleteMany({ where });
    await db.dispute.deleteMany({ where });
    await db.settlementBatch.deleteMany({ where });
    await db.cityMapping.deleteMany({ where });
    await db.courierAccount.deleteMany({ where });
    await db.shipmentEvent.deleteMany({ where });
    await db.orderLine.deleteMany({ where });
    await db.order.deleteMany({ where });
    await db.product.deleteMany({ where });
    await db.tenant.deleteMany({ where: { id: { in: ids } } });
  }
  // By id as well, so changing DEMO_EMAIL never leaves the old demo user behind.
  await db.user.deleteMany({ where: { OR: [{ email: DEMO_EMAIL }, { id: "usr_demo" }] } });
}

type OrderSeed = {
  number: number;
  status: ParcelStatus;
  courier?: Courier;
  name: string;
  city: string;
  cityInput?: string;
  cityMatch?: string | null;
  phone?: string;
  address?: string;
  lines: Array<{ sku: string; qty?: number; variant?: string }>;
  deliveryFee?: number;
  placedAt?: Date;
  packed?: boolean;
  weightGrams?: number;
  /** Book through the sandbox at this time so tracking progresses realistically. */
  bookedAt?: Date;
  rider?: [string, string];
  eta?: Date;
  events?: Array<{ title: string; at?: Date; expected?: Date; note?: string; status: "done" | "current" | "upcoming" }>;
};

async function main() {
  await reset(["noortextiles", "zaristudio"]);

  // ------------------------------------------------------------ tenants
  const noor = await db.tenant.create({
    data: {
      slug: "noortextiles", name: "Noor Textiles", brand: "Noor", planName: "Growth plan", ordersLimit: 2000,
      nextOrderNumber: 4832, themeEdits: 6,
      theme: { primary: "#9C3D2A", background: "#F7EFE2", accent: "#E2A93B", secondary: "#2D6A6A", onPrimary: "#FFFCF5" },
      domains: {
        create: [
          { host: "noortextiles.crackastore.com", kind: "platform", status: "live", verifiedAt: now },
          { host: "noortextiles.pk", kind: "custom", status: "pending_dns", checkedAt: minutes(-1) },
        ],
      },
    },
  });
  const zari = await db.tenant.create({
    data: {
      slug: "zaristudio", name: "Zari Studio", brand: "Zari", nextOrderNumber: 1002, language: "ur",
      theme: { primary: "#2D6A6A", background: "#F3F0E8", accent: "#E2A93B", secondary: "#9C3D2A", onPrimary: "#FFFCF5" },
      domains: { create: [{ host: "zaristudio.crackastore.com", kind: "platform", status: "live", verifiedAt: now }] },
    },
  });

  // --------------------------------------------------------- demo user
  const userId = "usr_demo";
  await db.user.create({
    data: {
      id: userId, name: "Ahad", email: DEMO_EMAIL, emailVerified: true,
      accounts: { create: { id: "acc_demo", accountId: userId, providerId: "credential", password: await hashPassword(DEMO_PASSWORD) } },
      memberships: { create: [{ tenantId: noor.id, role: "owner" }, { tenantId: zari.id, role: "owner" }] },
    },
  });

  // ----------------------------------------------------------- products
  const shawlColors = [
    { name: "Teal", hex: "#2D6A6A", art: teal },
    { name: "Brick", hex: "#9C3D2A", art: brick },
    { name: "Mustard", hex: "#E2A93B", art: mustard },
    { name: "Olive", hex: "#4B5E3A", art: olive },
  ];
  const noorProductRows: Array<Omit<Prisma.ProductCreateManyInput, "tenantId" | "art" | "colors"> & { art: { base: string; stripe: string }; colors?: unknown[] }> = [
    { slug: "kashmiri-wool-shawl", name: "Kashmiri Wool Shawl", sku: "NW-101", status: "active", variantCount: 12, stock: 37, price: rs(6450), compareAtPrice: rs(7500), sold30d: 142, art: teal, colors: shawlColors, sizes: ["Regular", "Large"], collection: "Shawls", createdAt: days(-3) },
    { slug: "embroidered-khaddar-suit", name: "Embroidered Khaddar Suit", sku: "NW-204", status: "active", variantCount: 6, stock: 54, price: rs(4900), sold30d: 96, art: brick, collection: "Suits", createdAt: days(-4) },
    { slug: "pashmina-wrap", name: "Pashmina Wrap", sku: "NW-118", status: "active", variantCount: 3, stock: 8, price: rs(8200), sold30d: 71, art: mustard, collection: "Shawls", createdAt: days(-5) },
    { slug: "winter-kurta", name: "Winter Kurta", sku: "NW-310", status: "active", variantCount: 5, stock: 23, price: rs(3200), sold30d: 64, art: olive, collection: "Kurtas", createdAt: days(-6) },
    { slug: "wool-cap-set", name: "Wool Cap Set", sku: "NW-402", status: "draft", variantCount: 2, stock: 0, price: rs(1800), art: art("#6E5A80", cream), collection: "Accessories", createdAt: days(-7) },
    { slug: "fleece-gloves", name: "Fleece Gloves", sku: "NW-415", status: "active", variantCount: 4, stock: 5, price: rs(950), sold30d: 58, art: art("#2F5D8A", cream), collection: "Accessories", createdAt: days(-8) },
    { slug: "printed-lawn-dupatta", name: "Printed Lawn Dupatta", sku: "NW-233", status: "active", variantCount: 8, stock: 112, price: rs(2300), sold30d: 40, art: art("#B8533A", cream), collection: "Sale", createdAt: days(-9) },
    { slug: "heritage-chadar", name: "Heritage Chadar", sku: "NW-120", status: "draft", variantCount: 2, stock: 19, price: rs(5600), sold30d: 12, art: art("#2D6A6A", "#E2A93B"), collection: "Shawls", createdAt: days(-10) },
  ];
  const noorProducts: Prisma.ProductCreateManyInput[] = noorProductRows.map((p) => ({
    ...p,
    tenantId: noor.id,
    colors: (p.colors ?? [{ name: "Default", hex: p.art.base, art: p.art }]) as Prisma.InputJsonValue,
  }));
  await db.product.createMany({ data: noorProducts });
  const products = await db.product.findMany({ where: { tenantId: noor.id } });
  const bySku = new Map(products.map((p) => [p.sku, p]));

  await db.product.createMany({
    data: [
      { tenantId: zari.id, slug: "gota-clutch", name: "Gota Clutch", sku: "ZS-001", status: "active", stock: 14, lowStockAt: 5, price: rs(2750), sold30d: 22, art: art("#2D6A6A", "#E2A93B"), colors: [{ name: "Teal", hex: "#2D6A6A", art: art("#2D6A6A", "#E2A93B") }], collection: "Bags" },
      { tenantId: zari.id, slug: "zari-dupatta", name: "Zari Dupatta", sku: "ZS-002", status: "active", stock: 30, lowStockAt: 5, price: rs(3900), sold30d: 17, art: art("#E2A93B", "#2D6A6A"), colors: [{ name: "Gold", hex: "#E2A93B", art: art("#E2A93B", "#2D6A6A") }], collection: "Dupattas" },
    ],
  });

  // ------------------------------------------------------------- orders
  const hira = { name: "Hira Malik", phone: "+92 300 1234567", address: "House 14, Street 7, Gulberg III, Lahore" };
  const orders: OrderSeed[] = [
    {
      number: 4831, status: "booked", courier: "postex", ...hira, city: "Lahore", lines: [{ sku: "NW-101", variant: "Teal · Large" }],
      placedAt: minutes(-7), packed: true, bookedAt: minutes(-2), eta: days(2),
      events: [
        { title: "Order placed", at: minutes(-7), status: "done" },
        { title: "Packed at Noor Textiles", at: minutes(-2), status: "done" },
        { title: "Handed to PostEx", status: "current" },
        { title: "Out for delivery", expected: days(1), status: "upcoming" },
        { title: "Delivered · pay rider", expected: days(2), status: "upcoming" },
      ],
    },
    {
      number: 4821, status: "out_for_delivery", courier: "postex", ...hira, city: "Lahore", lines: [{ sku: "NW-101", variant: "Teal · Large" }],
      placedAt: hours(-36), packed: true, bookedAt: hours(-27), rider: ["Kamran", "0321 ••• 4471"], eta: hours(2),
      events: [
        { title: "Booked with PostEx", at: hours(-35), note: "label printed", status: "done" },
        { title: "Picked up from Noor Textiles", at: hours(-29), status: "done" },
        { title: "Departed Faisalabad hub", at: hours(-22), status: "done" },
        { title: "Arrived at Lahore hub", at: hours(-15), status: "done" },
        { title: "Out for delivery · Lahore", at: hours(-1), note: "Rider Kamran", status: "current" },
        { title: "Delivered", expected: hours(2), status: "upcoming" },
      ],
    },
    { number: 4820, status: "in_transit", courier: "tcs", name: "Usman Tariq", city: "Karachi", lines: [{ sku: "NW-310" }], placedAt: hours(-30), packed: true, bookedAt: hours(-14) },
    { number: 4819, status: "delivered", courier: "leopards", name: "Ayesha Noor", city: "Islamabad", lines: [{ sku: "NW-118" }, { sku: "NW-204" }], deliveryFee: 0, placedAt: hours(-50), packed: true },
    { number: 4818, status: "attempt_failed", courier: "postex", name: "Bilal Ahmed", city: "Faisalabad", lines: [{ sku: "NW-233" }], deliveryFee: rs(450), placedAt: hours(-52), packed: true },
    { number: 4817, status: "booked", courier: "tcs", name: "Sana Rehman", city: "Peshawar", lines: [{ sku: "NW-120" }, { sku: "NW-233" }], placedAt: hours(-6), packed: true, bookedAt: hours(-1) },
    // Packed, waiting in Dispatch.
    { number: 4816, status: "pending", name: "Zainab Iqbal", city: "Lahore", lines: [{ sku: "NW-204" }], weightGrams: 500, packed: true, placedAt: hours(-5) },
    { number: 4815, status: "pending", name: "Hamza Sheikh", city: "Karachi", lines: [{ sku: "NW-118" }], weightGrams: 1200, packed: true, placedAt: hours(-5) },
    { number: 4814, status: "pending", name: "Mehwish Ali", city: "Rawalpindi", cityInput: "Pindi", lines: [{ sku: "NW-310" }], weightGrams: 600, packed: true, placedAt: hours(-4) },
    { number: 4813, status: "pending", name: "Danish Raza", city: "Multan", lines: [{ sku: "NW-204" }], weightGrams: 900, packed: true, placedAt: hours(-4) },
    { number: 4812, status: "pending", name: "Rabia Khan", city: "Lahor", cityInput: "Lahor", cityMatch: null, lines: [{ sku: "NW-233" }], weightGrams: 400, packed: true, placedAt: hours(-3) },
    { number: 4811, status: "pending", name: "Faizan Butt", city: "Sialkot", lines: [{ sku: "NW-118" }, { sku: "NW-310" }], weightGrams: 1500, packed: true, placedAt: hours(-3) },
    { number: 4810, status: "pending", name: "Noor Fatima", city: "Quetta", lines: [{ sku: "NW-101", variant: "Teal · Regular" }], weightGrams: 700, packed: true, placedAt: hours(-2) },
    { number: 4809, status: "pending", name: "Imran Qureshi", city: "Hyderabad", lines: [{ sku: "NW-118" }], weightGrams: 1100, packed: true, placedAt: hours(-2) },
    { number: 4808, status: "pending", name: "Saima Yousaf", city: "Gujranwala", lines: [{ sku: "NW-204" }], weightGrams: 600, packed: true, placedAt: hours(-1) },
    { number: 4807, status: "returned", courier: "tcs", name: "Kiran Shah", city: "Sukkur", lines: [{ sku: "NW-233" }], placedAt: days(-6), packed: true },
  ];

  const bookWithSandbox = async (courier: CourierId, ref: number, at: Date) =>
    (await sandboxTransport(courier, () => at).book(
      { orderRef: String(ref), codAmount: 0, weightGrams: 500, pieces: 1, customer: { name: "", phone: "", address: "", city: "" } },
      { apiKey: "seed" },
    )).trackingNo;

  for (const o of orders) {
    const trackingNo = o.bookedAt && o.courier ? await bookWithSandbox(o.courier, o.number, o.bookedAt) : undefined;
    const lines = o.lines.map((l) => {
      const p = bySku.get(l.sku)!;
      return {
        tenantId: noor.id, productId: p.id, name: p.name, sku: p.sku, qty: l.qty ?? 1, unitPrice: p.price, art: p.art as object,
        variant: l.variant ?? ((p.colors as Array<{ name: string }>)[0]?.name ?? "Default"),
      };
    });
    await db.order.create({
      data: {
        tenantId: noor.id, number: o.number, placedAt: o.placedAt ?? hours(-8), status: o.status, courier: o.courier ?? null,
        customerName: o.name, customerPhone: o.phone ?? "+92 300 0000000", customerCity: o.city,
        customerAddress: o.address ?? `${o.city}`, cityInput: o.cityInput ?? o.city,
        cityMatch: o.cityMatch === null ? null : (o.cityMatch ?? o.city),
        deliveryFee: o.deliveryFee ?? rs(200), packed: o.packed ?? false, weightGrams: o.weightGrams ?? 800,
        trackingNo, riderName: o.rider?.[0], riderPhoneMasked: o.rider?.[1], eta: o.eta,
        lines: { create: lines },
        events: { create: (o.events ?? []).map((e, i) => ({ ...e, tenantId: noor.id, position: i })) },
      },
    });
  }

  await db.order.create({
    data: {
      tenantId: zari.id, number: 1001, status: "booked", courier: "postex", customerName: "Mariam Aziz", customerPhone: "+92 300 0000000",
      customerCity: "Lahore", customerAddress: "Lahore", cityInput: "Lahore", cityMatch: "Lahore", deliveryFee: rs(250), packed: true,
      lines: { create: [{ tenantId: zari.id, name: "Gota Clutch", variant: "Teal", sku: "ZS-001", qty: 1, unitPrice: rs(2750), art: art("#2D6A6A", "#E2A93B") }] },
    },
  });

  // ----------------------------------------------------------- couriers
  await db.courierAccount.createMany({
    data: [
      { tenantId: noor.id, courier: "postex", connected: true, keyCiphertext: encryptSecret("dev-postex-sandbox-key-a91f"), keyLast4: "a91f", secondValue: "Noor Textiles, Faisalabad", autoBook: true, lastSyncedAt: minutes(-4) },
      { tenantId: noor.id, courier: "tcs", connected: true, keyCiphertext: encryptSecret("dev-tcs-sandbox-key-3c07"), keyLast4: "3c07", secondValue: "KHI-445210", autoBook: false, lastSyncedAt: minutes(-4) },
      { tenantId: noor.id, courier: "leopards" },
      { tenantId: noor.id, courier: "trax" },
    ],
  });
  await db.cityMapping.createMany({
    data: [
      { tenantId: noor.id, input: "Lahor", mappedTo: "Lahore", auto: true },
      { tenantId: noor.id, input: "Pindi", mappedTo: "Rawalpindi", auto: true },
      { tenantId: noor.id, input: "Isb", mappedTo: "Islamabad", auto: true },
      { tenantId: noor.id, input: "Sheikhupura Rd", mappedTo: null },
    ],
  });

  // -------------------------------------------------------------- money
  const weekOf = days(-7);
  const prevWeek = days(-14);
  await db.settlementBatch.createMany({
    data: [
      { tenantId: noor.id, courier: "postex", batch: "PX-7741", expected: rs(168900), collected: rs(134700), remitted: rs(104700), parcels: 52, status: "scheduled", paysOn: "Thu", weekOf },
      { tenantId: noor.id, courier: "tcs", batch: "CPR-2291", expected: rs(212400), collected: rs(107100), remitted: rs(87100), parcels: 60, status: "mismatch", weekOf },
      { tenantId: noor.id, courier: "leopards", batch: "LP-5530", expected: rs(101000), collected: rs(93200), remitted: rs(78800), parcels: 35, status: "scheduled", paysOn: "Mon", weekOf },
      { tenantId: noor.id, courier: "postex", batch: "PX-7702", expected: rs(142300), collected: rs(142300), remitted: rs(142300), parcels: 44, status: "paid", weekOf: prevWeek },
      { tenantId: noor.id, courier: "tcs", batch: "CPR-2260", expected: rs(188700), collected: rs(188700), remitted: rs(188700), parcels: 51, status: "paid", weekOf: prevWeek },
      { tenantId: noor.id, courier: "leopards", batch: "LP-5498", expected: rs(96500), collected: rs(96500), remitted: rs(96500), parcels: 30, status: "paid", weekOf: prevWeek },
    ],
  });
  const tcsBatch = await db.settlementBatch.findFirstOrThrow({ where: { tenantId: noor.id, batch: "CPR-2291" } });
  await db.dispute.create({
    data: {
      tenantId: noor.id, batchId: tcsBatch.id,
      parcels: {
        create: [
          { tenantId: noor.id, orderNumber: 4790, deliveredAt: days(-10), amount: rs(9200) },
          { tenantId: noor.id, orderNumber: 4783, deliveredAt: days(-11), amount: rs(6400) },
          { tenantId: noor.id, orderNumber: 4775, deliveredAt: days(-12), amount: rs(2800) },
        ],
      },
    },
  });

  // ----------------------------------------------------------- dispatch
  await db.scanEvent.createMany({
    data: [
      { tenantId: noor.id, at: minutes(-1), orderNumber: 4821, result: "verified", courier: "postex" },
      { tenantId: noor.id, at: minutes(-2), orderNumber: 4820, result: "wrong_courier", courier: "postex", expectedCourier: "tcs" },
      { tenantId: noor.id, at: minutes(-2), orderNumber: 4819, result: "verified", courier: "leopards" },
      { tenantId: noor.id, at: minutes(-3), orderNumber: 4817, result: "verified", courier: "tcs" },
      { tenantId: noor.id, at: minutes(-4), orderNumber: 4807, result: "returned", courier: "tcs" },
    ],
  });

  // --------------------------------------------------------- storefront
  await db.storePage.create({ data: { tenantId: noor.id, slug: "home", title: "Home page", blocks: homePage, publishedBlocks: homePage, publishedAt: minutes(-30), savedAt: minutes(-5) } });
  await db.storePage.create({ data: { tenantId: zari.id, slug: "home", title: "Home page", blocks: zariHomePage, publishedBlocks: zariHomePage, publishedAt: now } });

  console.log(`Seeded ${noor.name} and ${zari.name}. Demo login: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
