"use server";

import { resolveCname } from "node:dns/promises";
import { prisma, withTenant, type Tx } from "@crackastore/db";
import { decryptSecret, encryptSecret } from "@crackastore/db/crypto";
import { COURIER_NAMES, createAdapter, CourierError, type CourierId } from "@crackastore/couriers";
import { updateTag } from "next/cache";
import { STORES_CNAME_TARGET } from "../config";
import { AUTO_COURIER_BY_CITY, COURIER_CITIES } from "../data/couriers";
import { getAdminContext } from "../data/tenant";
import { tags } from "../storefront/data";

const COURIERS: CourierId[] = ["postex", "tcs", "leopards", "trax"];
const isCourier = (c: unknown): c is CourierId => COURIERS.includes(c as CourierId);
const isCity = (c: unknown): c is string => (COURIER_CITIES as readonly string[]).includes(c as string);

async function tenantTx<T>(fn: (tx: Tx, tenantId: string) => Promise<T>) {
  const { tenant } = await getAdminContext();
  return withTenant(tenant.id, (tx) => fn(tx, tenant.id));
}

/** Decrypted credentials for one courier — server only, never returned to the client. */
async function credsFor(tx: Tx, courier: CourierId) {
  const acc = await tx.courierAccount.findFirst({ where: { courier, connected: true } });
  if (!acc?.keyCiphertext) return null;
  return { apiKey: decryptSecret(acc.keyCiphertext), account: acc.secondValue ?? undefined };
}

// ------------------------------------------------------------- dispatch

export interface BookResult {
  booked: Array<{ number: number; courier: CourierId; trackingNo: string }>;
  failed: Array<{ number: number; error: string }>;
}

/** Book packed orders with their (auto-picked) courier. */
export async function bookParcels(numbers: number[]): Promise<BookResult> {
  const list = [...new Set(numbers.filter(Number.isInteger))].slice(0, 100);
  return tenantTx(async (tx, tenantId) => {
    const orders = await tx.order.findMany({ where: { number: { in: list }, status: "pending", packed: true }, include: { lines: true } });
    const result: BookResult = { booked: [], failed: [] };
    for (const number of list) {
      const o = orders.find((x) => x.number === number);
      if (!o) { result.failed.push({ number, error: "Not ready to ship" }); continue; }
      if (!o.cityMatch) { result.failed.push({ number, error: "City needs a fix" }); continue; }
      const courier = o.courier ?? AUTO_COURIER_BY_CITY[o.cityMatch];
      if (!courier) { result.failed.push({ number, error: "No courier covers this city" }); continue; }
      const creds = await credsFor(tx, courier);
      if (!creds) { result.failed.push({ number, error: `${COURIER_NAMES[courier]} is not connected` }); continue; }
      try {
        const cod = o.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0) + o.deliveryFee;
        const { trackingNo } = await createAdapter(courier).book(
          {
            orderRef: String(o.number), codAmount: cod, weightGrams: o.weightGrams,
            pieces: o.lines.reduce((s, l) => s + l.qty, 0),
            customer: { name: o.customerName, phone: o.customerPhone, address: o.customerAddress, city: o.cityMatch },
          },
          creds,
        );
        const now = new Date();
        await tx.order.update({ where: { id: o.id }, data: { courier, status: "booked", trackingNo } });
        await tx.shipmentEvent.deleteMany({ where: { orderId: o.id, status: "upcoming" } });
        await tx.shipmentEvent.updateMany({ where: { orderId: o.id, status: "current" }, data: { status: "done", at: now } });
        const position = await tx.shipmentEvent.count({ where: { orderId: o.id } });
        await tx.shipmentEvent.createMany({
          data: [
            { tenantId, orderId: o.id, position, title: `Handed to ${COURIER_NAMES[courier]}`, at: now, note: "label printed", status: "current" },
            { tenantId, orderId: o.id, position: position + 1, title: "Out for delivery", status: "upcoming" },
            { tenantId, orderId: o.id, position: position + 2, title: "Delivered", status: "upcoming" },
          ],
        });
        result.booked.push({ number, courier, trackingNo });
      } catch (e) {
        result.failed.push({ number, error: e instanceof CourierError ? e.message : "Courier did not respond" });
      }
    }
    return result;
  });
}

/** Set the courier city for an order whose city didn't match, and remember the mapping. */
export async function fixOrderCity(number: number, city: string): Promise<{ courier: CourierId | null }> {
  if (!isCity(city)) throw new Error("Unknown city");
  return tenantTx(async (tx, tenantId) => {
    const o = await tx.order.findFirst({ where: { number } });
    if (!o) throw new Error("Order not found");
    await tx.order.update({ where: { id: o.id }, data: { cityMatch: city, customerCity: city } });
    await tx.cityMapping.upsert({
      where: { tenantId_input: { tenantId, input: o.cityInput } },
      create: { tenantId, input: o.cityInput, mappedTo: city, auto: false },
      update: { mappedTo: city, auto: false },
    });
    return { courier: AUTO_COURIER_BY_CITY[city] ?? null };
  });
}

export type ScanOutcome =
  | { kind: "verified" | "wrong_courier" | "returned"; number: number; customer: string; city: string; cod: number; courier: CourierId; at: string }
  | { kind: "unknown"; number: number };

/** Record a barcode scan at handover and say whether the parcel belongs to this courier. */
export async function recordScan(number: number, handoverCourier: CourierId): Promise<ScanOutcome> {
  if (!Number.isInteger(number) || !isCourier(handoverCourier)) return { kind: "unknown", number };
  return tenantTx(async (tx, tenantId) => {
    const o = await tx.order.findFirst({ where: { number }, include: { lines: true } });
    if (!o || !o.courier) return { kind: "unknown" as const, number };
    const kind = o.status === "returned" || o.status === "attempt_failed" ? "returned" : o.courier !== handoverCourier ? "wrong_courier" : "verified";
    const at = new Date();
    await tx.scanEvent.create({
      data: { tenantId, at, orderNumber: number, result: kind, courier: handoverCourier, expectedCourier: kind === "wrong_courier" ? o.courier : null },
    });
    return {
      kind, number, customer: o.customerName, city: o.customerCity, courier: o.courier, at: at.toISOString(),
      cod: o.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0) + o.deliveryFee,
    };
  });
}

// --------------------------------------------------------------- orders

/**
 * Merchant confirms a new order and packs it. If the auto-picked courier has
 * "book automatically" on, the parcel is booked straight away.
 */
export async function confirmOrder(number: number): Promise<{ packed: boolean; booked?: string; error?: string }> {
  const { autoBook } = await tenantTx(async (tx) => {
    const o = await tx.order.findFirst({ where: { number, status: "pending" } });
    if (!o) throw new Error("Order not waiting for confirmation");
    if (!o.packed) {
      await tx.order.update({ where: { id: o.id }, data: { packed: true } });
      await tx.shipmentEvent.updateMany({ where: { orderId: o.id, title: { startsWith: "Packed" } }, data: { status: "done", at: new Date() } });
    }
    const courier = o.courier ?? (o.cityMatch ? AUTO_COURIER_BY_CITY[o.cityMatch] : undefined);
    const acc = courier ? await tx.courierAccount.findFirst({ where: { courier, connected: true, autoBook: true } }) : null;
    return { autoBook: Boolean(acc) };
  });
  if (!autoBook) return { packed: true };
  const res = await bookParcels([number]);
  return res.booked[0] ? { packed: true, booked: res.booked[0].trackingNo } : { packed: true, error: res.failed[0]?.error };
}

// ------------------------------------------------------------- couriers

export async function connectCourier(courier: CourierId, apiKey: string, second: string): Promise<{ ok: boolean; error?: string }> {
  if (!isCourier(courier)) return { ok: false, error: "Unknown courier" };
  const key = apiKey.trim();
  if (key.length < 8 || key.length > 500) return { ok: false, error: "Paste the full API key." };
  const ok = await createAdapter(courier).verify({ apiKey: key, account: second });
  if (!ok) return { ok: false, error: `${COURIER_NAMES[courier]} rejected that key.` };
  await tenantTx((tx, tenantId) =>
    tx.courierAccount.upsert({
      where: { tenantId_courier: { tenantId, courier } },
      create: { tenantId, courier, connected: true, keyCiphertext: encryptSecret(key), keyLast4: key.slice(-4), secondValue: second.trim().slice(0, 200) || null, lastSyncedAt: new Date() },
      update: { connected: true, keyCiphertext: encryptSecret(key), keyLast4: key.slice(-4), secondValue: second.trim().slice(0, 200) || null, lastSyncedAt: new Date() },
    }),
  );
  return { ok: true };
}

export async function setAutoBook(courier: CourierId, on: boolean): Promise<void> {
  if (!isCourier(courier)) return;
  await tenantTx((tx) => tx.courierAccount.updateMany({ where: { courier }, data: { autoBook: on } }));
}

export async function updateCourierDetail(courier: CourierId, value: string): Promise<void> {
  if (!isCourier(courier)) return;
  await tenantTx((tx) => tx.courierAccount.updateMany({ where: { courier, connected: true }, data: { secondValue: value.trim().slice(0, 200) } }));
}

export async function testCourier(courier: CourierId): Promise<{ ok: boolean }> {
  if (!isCourier(courier)) return { ok: false };
  return tenantTx(async (tx) => {
    const creds = await credsFor(tx, courier);
    const ok = creds ? await createAdapter(courier).verify(creds) : false;
    if (ok) await tx.courierAccount.updateMany({ where: { courier }, data: { lastSyncedAt: new Date() } });
    return { ok };
  });
}

/** Map what customers type to a courier city; unblocks waiting orders. */
export async function setCityMapping(id: string, city: string): Promise<{ ordersFixed: number }> {
  if (!isCity(city)) throw new Error("Unknown city");
  return tenantTx(async (tx) => {
    const m = await tx.cityMapping.update({ where: { id }, data: { mappedTo: city, auto: false } });
    const fixed = await tx.order.updateMany({
      where: { cityInput: { equals: m.input, mode: "insensitive" }, cityMatch: null, status: "pending" },
      data: { cityMatch: city, customerCity: city },
    });
    return { ordersFixed: fixed.count };
  });
}

// --------------------------------------------------------------- domain

/** Check the merchant's DNS; mark the domain live when the CNAME points at us. */
export async function verifyDomain(host: string): Promise<{ status: "live" | "pending_dns"; found: string[] }> {
  const { tenant } = await getAdminContext();
  const target = STORES_CNAME_TARGET;
  const db = prisma();
  const domain = await db.domain.findFirst({ where: { host, tenantId: tenant.id, kind: "custom" } });
  if (!domain) throw new Error("Domain not found");
  let found: string[] = [];
  try {
    found = (await resolveCname(host)).map((h) => h.toLowerCase().replace(/\.$/, ""));
  } catch {
    found = [];
  }
  const live = found.includes(target);
  await db.domain.update({
    where: { id: domain.id },
    data: { checkedAt: new Date(), ...(live ? { status: "live", verifiedAt: new Date() } : {}) },
  });
  if (live) updateTag(tags.host(host));
  return { status: live ? "live" : "pending_dns", found };
}

// ----------------------------------------------------------------- money

export async function openDispute(batch: string): Promise<{ ok: boolean }> {
  await tenantTx(async (tx) => {
    const b = await tx.settlementBatch.findFirst({ where: { batch } });
    if (!b) throw new Error("Batch not found");
    await tx.dispute.updateMany({ where: { batchId: b.id, openedAt: null }, data: { openedAt: new Date() } });
  });
  return { ok: true };
}

// ---------------------------------------------------------- storefront
