"use server";

import { Prisma, withTenant, type Tx } from "@crackastore/db";
import { updateTag } from "next/cache";
import type { Block, ImageRef } from "../storefront/blocks";
import { toJson } from "../data/json";
import { getAdminContext } from "../data/tenant";
import { ImageError, storeProductImage } from "../storage";
import { tags } from "../storefront/data";
import { parseDesign, parseTheme, type StoreLook } from "../storefront/design";
import { pageKindOf, type PageKind } from "../storefront/schema";
import { defaultTemplate } from "../storefront/templates";
import { forPage, parseBlocks, readBlocks } from "../storefront/validate";

/**
 * Storefront editor. Drafts (sections + theme + design) autosave; shoppers
 * only see what was last published. Everything from the browser is rebuilt
 * by the validators, and images must be this store's own uploads.
 */

function cleanLook(tenantId: string, look: unknown): StoreLook {
  const lookObj = (typeof look === "object" && look !== null ? look : {}) as Record<string, unknown>;
  return { theme: parseTheme(lookObj.theme), design: parseDesign(lookObj.design, { tenantId }) };
}

const TEMPLATE_TITLES: Record<"product" | "collection", string> = { product: "Product page", collection: "Collection page" };

/**
 * Find the page being edited and what kind it is. Template rows are created
 * on first save; any other page must already exist.
 */
async function resolvePage(tx: Tx, tenantId: string, slug: string) {
  const row = await tx.storePage.findUnique({ where: { tenantId_slug: { tenantId, slug } } });
  const kind = pageKindOf(slug, row?.kind);
  if (row) return { row, kind };
  if (kind === "product" || kind === "collection") {
    const blocks = toJson(defaultTemplate(kind));
    const created = await tx.storePage.create({
      data: { tenantId, slug, title: TEMPLATE_TITLES[kind], kind: "template", blocks, publishedBlocks: blocks, publishedAt: new Date(), menu: "none" },
    });
    return { row: created, kind };
  }
  throw new Error("Page not found");
}

const cleanBlocks = (tenantId: string, kind: PageKind, blocks: unknown) => forPage(kind, parseBlocks(blocks, { tenantId }));

export async function saveDraft(slug: string, blocks: unknown, look: unknown): Promise<{ savedAt: string }> {
  const { tenant } = await getAdminContext();
  const draftLook = cleanLook(tenant.id, look);
  return withTenant(tenant.id, async (tx) => {
    const { row, kind } = await resolvePage(tx, tenant.id, slug);
    const page = await tx.storePage.update({
      where: { id: row.id },
      data: { blocks: toJson(cleanBlocks(tenant.id, kind, blocks)), savedAt: new Date() },
    });
    await tx.tenant.update({ where: { id: tenant.id }, data: { draftLook: toJson(draftLook) } });
    return { savedAt: page.savedAt.toISOString() };
  });
}

/** Publish the page and the store's look: the live storefront updates on the next request. */
export async function publishDraft(slug: string, blocks: unknown, look: unknown): Promise<{ publishedAt: string }> {
  const { tenant } = await getAdminContext();
  const live = cleanLook(tenant.id, look);
  const publishedAt = new Date();
  await withTenant(tenant.id, async (tx) => {
    const { row, kind } = await resolvePage(tx, tenant.id, slug);
    const clean = toJson(cleanBlocks(tenant.id, kind, blocks));
    await tx.storePage.update({
      where: { id: row.id },
      data: { blocks: clean, publishedBlocks: clean, publishedAt, savedAt: publishedAt },
    });
    await tx.tenant.update({
      where: { id: tenant.id },
      data: { theme: toJson(live.theme), design: toJson(live.design), draftLook: Prisma.DbNull, themeEdits: { increment: 1 } },
    });
  });
  updateTag(tags.pages(tenant.id));
  updateTag(tags.store(tenant.id));
  return { publishedAt: publishedAt.toISOString() };
}

/** Throw away unpublished changes (this page and the look) and return what the store shows now. */
export async function discardDraft(slug: string): Promise<{ blocks: Block[]; look: StoreLook; savedAt: string }> {
  const { tenant } = await getAdminContext();
  return withTenant(tenant.id, async (tx) => {
    const { row, kind } = await resolvePage(tx, tenant.id, slug);
    const blocks = forPage(kind, readBlocks(row.publishedBlocks ?? row.blocks));
    const page = await tx.storePage.update({ where: { id: row.id }, data: { blocks: toJson(blocks), savedAt: new Date() } });
    const t = await tx.tenant.update({ where: { id: tenant.id }, data: { draftLook: Prisma.DbNull }, select: { theme: true, design: true } });
    return { blocks, look: { theme: parseTheme(t.theme, tenant.theme), design: parseDesign(t.design) }, savedAt: page.savedAt.toISOString() };
  });
}

export type UploadResult = { ok: true; image: ImageRef } | { ok: false; error: string };

/** Upload a section image or logo; resized to 400/800/1200 WebP. */
export async function uploadEditorImage(form: FormData): Promise<UploadResult> {
  const { tenant } = await getAdminContext();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose an image to upload." };
  const alt = String(form.get("alt") ?? "").trim();
  try {
    const stored = await storeProductImage(tenant.id, file, alt || file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " "));
    return { ok: true, image: stored };
  } catch (e) {
    if (e instanceof ImageError) return { ok: false, error: e.message };
    console.error("editor upload failed", e);
    return { ok: false, error: "Upload failed. Try a smaller JPG or PNG." };
  }
}
