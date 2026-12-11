"use server";

import { resolveCname } from "node:dns/promises";
import { prisma, withTenant, type Tx } from "@crackastore/db";
import {
  bookParcelsForStore,
  packOrder,
  type BookResult,
} from "@crackastore/store";
import { updateTag } from "next/cache";
import { STORES_CNAME_TARGET } from "../config";
import { CITIES } from "../data/cities";
import { getAdminContext } from "../data/tenant";
import { provisionPlatformDomain } from "../domains/provision";
import { tags } from "../storefront/data";

const isCity = (c: unknown): c is string => (CITIES as readonly string[]).includes(c as string);

async function tenantTx<T>(fn: (tx: Tx, tenantId: string) => Promise<T>) {
  const { tenant } = await getAdminContext();
  return withTenant(tenant.id, (tx) => fn(tx, tenant.id));
}

export type { BookResult };

// ------------------------------------------------------------- dispatch

/** Book packed orders (tracking number + booked status). */
export async function bookParcels(numbers: number[]): Promise<BookResult> {
  const { tenant } = await getAdminContext();
  return bookParcelsForStore(tenant.id, numbers);
}

/** Set the city for an order whose city didn't match, and remember the mapping. */
export async function fixOrderCity(number: number, city: string): Promise<{ ok: true }> {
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
    return { ok: true as const };
  });
}

export type ScanOutcome =
  | { kind: "verified" | "returned"; number: number; customer: string; city: string; cod: number; at: string }
  | { kind: "unknown"; number: number };

/** Record a barcode scan at handover. */
export async function recordScan(number: number): Promise<ScanOutcome> {
  if (!Number.isInteger(number)) return { kind: "unknown", number };
  return tenantTx(async (tx, tenantId) => {
    const o = await tx.order.findFirst({ where: { number }, include: { lines: true } });
    if (!o) return { kind: "unknown" as const, number };
    const kind = o.status === "returned" || o.status === "attempt_failed" ? "returned" : "verified";
    const at = new Date();
    await tx.scanEvent.create({
      data: { tenantId, at, orderNumber: number, result: kind },
    });
    return {
      kind, number, customer: o.customerName, city: o.customerCity, at: at.toISOString(),
      cod: o.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0) + o.deliveryFee,
    };
  });
}

// --------------------------------------------------------------- orders

/** Merchant confirms a new order and packs it. */
export async function confirmOrder(number: number): Promise<{ packed: boolean; booked?: string; error?: string }> {
  const { tenant } = await getAdminContext();
  const { packed } = await packOrder(tenant.id, number);
  return { packed };
}

/** Map what customers type to a city; unblocks waiting orders. */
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

/** Owner retries the automatic setup (Vercel + DNS) of the store's free address. */
export async function retryDomainSetup(host: string): Promise<{ ok: boolean; waiting?: boolean; error?: string }> {
  const { tenant, role } = await getAdminContext();
  if (role !== "owner") return { ok: false, error: "Only store owners can set up the address." };
  const domain = await prisma().domain.findFirst({ where: { host, tenantId: tenant.id, kind: "platform" }, select: { id: true } });
  if (!domain) return { ok: false, error: "Domain not found" };
  const result = await provisionPlatformDomain(domain.id);
  if (result.ok) updateTag(tags.host(host));
  return result;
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
