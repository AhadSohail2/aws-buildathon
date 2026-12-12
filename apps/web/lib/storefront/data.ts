import "server-only";

import { prisma, withTenant } from "@crackastore/db";
import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";
import { getTenantByHost } from "../data/tenant";
import { toProduct, toStorePage } from "../data/prisma-repository";
import type { Product, Tenant } from "../data/types";
import type { Block, MenuLink } from "./blocks";
import { parseDesign, type StoreDesign } from "./design";
import { TEMPLATE_SLUGS } from "./schema";
import { defaultTemplate } from "./templates";
import { forPage, readBlocks } from "./validate";

/**
 * Storefront reads are cached and tagged so pages stay static until the
 * merchant changes something:
 *   host:{host}            tenant lookup for a host
 *   t:{tenantId}           store settings and theme
 *   t:{tenantId}:products  catalog
 *   t:{tenantId}:pages     editor pages
 */
export const tags = {
  host: (host: string) => `host:${host}`,
  store: (tenantId: string) => `t:${tenantId}`,
  products: (tenantId: string) => `t:${tenantId}:products`,
  pages: (tenantId: string) => `t:${tenantId}:pages`,
};

export async function getStore(host: string): Promise<Tenant | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.host(host));
  let tenant: Tenant | null;
  try {
    tenant = await getTenantByHost(host);
  } catch (e) {
    // `next build` can run without a database (CI, a deploy whose DB is
    // private): prerender the store routes as "no store" and fill them in
    // at request time. At runtime a database error is a real error.
    // Only the placeholder host is prerendered then (knownStoreHosts finds none).
    if (process.env.NEXT_PHASE === "phase-production-build") return null;
    throw e;
  }
  if (tenant) cacheTag(tags.store(tenant.id));
  return tenant;
}

/** Resolve the store for a storefront request, or 404. */
export async function loadStore(host: string) {
  const tenant = await getStore(host);
  if (!tenant) notFound();
  // Hosts are rewritten by proxy.ts, so storefront links are root-relative.
  return { tenant, base: "" };
}

export type StoreBankAccount = { bankName: string; accountTitle: string; iban: string };

/** Bank account the merchant publishes at checkout for COD transfers. */
export async function getStoreBank(tenantId: string): Promise<StoreBankAccount | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.store(tenantId));
  const row = await withTenant(tenantId, (tx) => tx.paymentSettings.findFirst());
  if (!row?.bankName?.trim() || !row.accountTitle?.trim() || !row.iban) return null;
  return { bankName: row.bankName.trim(), accountTitle: row.accountTitle.trim(), iban: row.iban };
}

/**
 * What shoppers may see of a product. Cached results end up in page data
 * sent to the browser, so merchant-only fields (cost price, barcode, exact
 * sales) never leave the server.
 */
function toStoreProduct(row: Parameters<typeof toProduct>[0]): Product {
  return { ...toProduct(row), costPrice: undefined, barcode: undefined, updatedAt: undefined, sold30d: 0 };
}

export async function getStoreProducts(tenantId: string): Promise<Product[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.products(tenantId));
  const rows = await withTenant(tenantId, (tx) => tx.product.findMany({ where: { status: "active" }, orderBy: { createdAt: "desc" } }));
  // "Bestsellers" only needs the order, so real sales become a rank.
  const rank = new Map([...rows].sort((x, y) => y.sold30d - x.sold30d).map((r, i) => [r.id, rows.length - i]));
  return rows.map((r) => ({ ...toStoreProduct(r), sold30d: rank.get(r.id) ?? 0 }));
}

export async function getStoreProduct(tenantId: string, slug: string): Promise<Product | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.products(tenantId));
  const row = await withTenant(tenantId, (tx) => tx.product.findFirst({ where: { slug, status: "active" } }));
  return row ? toStoreProduct(row) : null;
}

export async function getStorePage(tenantId: string, slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.pages(tenantId));
  const row = await withTenant(tenantId, (tx) => tx.storePage.findFirst({ where: { slug, visible: true } }));
  if (!row) return null;
  // Shoppers only ever see the published version; drafts stay in the editor.
  const page = toStorePage({ ...row, blocks: row.publishedBlocks ?? row.blocks });
  return { ...page, blocks: forPage("home", readBlocks(page.blocks)) };
}

/** The published product or collection page template (the default until a merchant customises it). */
export async function getStoreTemplate(tenantId: string, kind: "product" | "collection"): Promise<Block[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.pages(tenantId));
  const row = await withTenant(tenantId, (tx) => tx.storePage.findFirst({ where: { slug: TEMPLATE_SLUGS[kind] } }));
  const blocks = row?.publishedBlocks ? readBlocks(row.publishedBlocks) : defaultTemplate(kind);
  return forPage(kind, blocks);
}

/** A visible content page (About, Returns…) by slug. */
export async function getStoreContentPage(tenantId: string, slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.pages(tenantId));
  const row = await withTenant(tenantId, (tx) => tx.storePage.findFirst({ where: { slug, kind: "content", visible: true } }));
  if (!row) return null;
  const page = toStorePage({ ...row, blocks: row.publishedBlocks ?? row.blocks });
  return { ...page, blocks: forPage("content", readBlocks(page.blocks)), seoDescription: row.seoDescription };
}

/** Store pages placed in the header/footer menus. */
export async function getStoreMenu(tenantId: string): Promise<{ header: MenuLink[]; footer: MenuLink[] }> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.pages(tenantId));
  const rows = await withTenant(tenantId, (tx) =>
    tx.storePage.findMany({ where: { kind: "content", visible: true, menu: { in: ["header", "footer"] } }, orderBy: { title: "asc" } }),
  );
  const link = (r: { title: string; slug: string }) => ({ label: r.title, href: `/pages/${r.slug}` });
  return { header: rows.filter((r) => r.menu === "header").map(link), footer: rows.filter((r) => r.menu === "footer").map(link) };
}

/** The published store-wide design (fonts, corners, logo, social). */
export async function getStoreDesign(tenantId: string): Promise<StoreDesign> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.store(tenantId));
  const row = await prisma().tenant.findUnique({ where: { id: tenantId }, select: { design: true } });
  return parseDesign(row?.design);
}

/** Header and footer for every store page: taken from the published home page. */
export interface StoreChrome {
  top: Block[];
  footer: Block[];
  menu: { header: MenuLink[]; footer: MenuLink[] };
  design: StoreDesign;
}

export async function getStoreChrome(tenantId: string): Promise<StoreChrome> {
  const [home, menu, design] = await Promise.all([getStorePage(tenantId, "home"), getStoreMenu(tenantId), getStoreDesign(tenantId)]);
  const blocks = home?.blocks ?? [];
  return {
    top: blocks.filter((b) => b.type === "announcement" || b.type === "header"),
    footer: blocks.filter((b) => b.type === "footer"),
    menu,
    design,
  };
}

/** Hosts to prerender at build time. Falls back to none if the DB is down. */
export async function knownStoreHosts(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  try {
    const { prisma } = await import("@crackastore/db");
    // Busiest stores first would be better; newest 50 keeps builds bounded as stores grow.
    const domains = await prisma().domain.findMany({
      where: { kind: "platform", status: "live" }, select: { host: true }, orderBy: { createdAt: "desc" }, take: 50,
    });
    return domains.map((d) => d.host);
  } catch {
    return [];
  }
}
