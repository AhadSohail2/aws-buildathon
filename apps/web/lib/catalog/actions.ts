"use server";

import { Prisma, prisma, withTenant, type Tx } from "@crackastore/db";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { toJson } from "../data/json";
import { getAdminContext } from "../data/tenant";
import { ImageError, storeProductImage, type StoredImage } from "../storage";
import { planFor, productLimitError } from "../plans";
import { tags } from "../storefront/data";
import { changeStock } from "./inventory";

class PlanLimitError extends Error {}
import { planImport, type ImportRow } from "./csv";
import { validateProduct, type FieldErrors, type ProductInput, type Raw } from "./product-input";

const CREAM = "#DAD7C8";

function toData(v: ProductInput) {
  const colors = v.colors.map((c) => ({ ...c, art: { base: c.hex, stripe: CREAM } }));
  const base = v.colors[0]?.hex ?? "#2D6A6A";
  return {
    name: v.name, slug: v.slug, sku: v.sku, description: v.description, status: v.status,
    price: v.price, compareAtPrice: v.compareAtPrice, costPrice: v.costPrice,
    stock: v.stock, lowStockAt: v.lowStockAt, weightGrams: v.weightGrams,
    collection: v.collection, tags: v.tags, sizes: v.sizes,
    barcode: v.barcode, seoTitle: v.seoTitle, seoDescription: v.seoDescription,
    variantCount: Math.max(1, Math.max(1, colors.length) * Math.max(1, v.sizes.length)),
    art: toJson({ base, stripe: CREAM }),
    colors: toJson(colors),
  };
}

function uniqueError(e: unknown): FieldErrors | null {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    const target = String((e.meta as { target?: unknown })?.target ?? "");
    return target.includes("sku") ? { sku: "Another product already uses this SKU." } : { slug: "Another product already uses this URL." };
  }
  return null;
}

export interface SaveProductState {
  errors?: FieldErrors;
}

/** Create or update a product from the add/edit form, including new images. */
export async function saveProduct(productId: string | null, _prev: SaveProductState, form: FormData): Promise<SaveProductState> {
  const { tenant, user } = await getAdminContext();
  const raw: Raw = {};
  for (const k of ["name", "slug", "sku", "description", "status", "price", "compareAtPrice", "costPrice", "stock", "lowStockAt", "weightGrams", "collection", "tags", "colors", "sizes", "barcode", "seoTitle", "seoDescription"] as const) {
    const v = form.get(k);
    if (typeof v === "string") raw[k] = v;
  }
  const res = validateProduct(raw);
  if (!res.ok) return { errors: res.errors };

  // Images: keep the ones still listed (must belong to this store), add uploads.
  let keep: StoredImage[] = [];
  try {
    keep = (JSON.parse(String(form.get("keepImages") ?? "[]")) as StoredImage[]).filter((i) => typeof i?.key === "string" && i.key.startsWith(`${tenant.id}/`));
  } catch {
    keep = [];
  }
  const uploads = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 8);
  const added: StoredImage[] = [];
  try {
    for (const file of uploads) added.push(await storeProductImage(tenant.id, file, res.value.name));
  } catch (e) {
    if (e instanceof ImageError) return { errors: { form: e.message } };
    throw e;
  }
  const images = [...keep, ...added].slice(0, 10);

  try {
    await withTenant(tenant.id, async (tx) => {
      // Stock goes through changeStock so the inventory history adds up.
      const { stock, ...data } = { ...toData(res.value), images: toJson(images) };
      let id = productId;
      if (id) {
        const n = await tx.product.updateMany({ where: { id }, data });
        if (n.count === 0) throw new Error("Product not found");
      } else {
        const limit = productLimitError(planFor(tenant.plan.name), await tx.product.count());
        if (limit) throw new PlanLimitError(limit);
        id = (await tx.product.create({ data: { ...data, stock: 0, tenantId: tenant.id } })).id;
      }
      // Existing products change stock through "Adjust stock" (no stale overwrite).
      if (!productId || form.has("stock")) await changeStock(tx, {
        tenantId: tenant.id, productId: id, set: stock, actor: user.name,
        reason: productId ? "correction" : "received", note: productId ? "Edited on the product page" : "Opening stock",
      });
    });
  } catch (e) {
    if (e instanceof PlanLimitError) return { errors: { form: e.message } };
    const err = uniqueError(e);
    if (err) return { errors: err };
    throw e;
  }
  updateTag(tags.products(tenant.id));
  redirect(productId ? `/admin/products/${productId}?saved=1` : "/admin/products?created=1");
}

export async function deleteProduct(productId: string): Promise<void> {
  const { tenant } = await getAdminContext();
  await withTenant(tenant.id, (tx) => tx.product.deleteMany({ where: { id: productId } }));
  updateTag(tags.products(tenant.id));
  redirect("/admin/products");
}

export interface ImportResult {
  error?: string;
  created: number;
  updated: number;
  skipped: number;
  attention: Array<{ line: number; name: string; errors: FieldErrors }>;
}

/**
 * Import mapped CSV rows. Validates again on the server (the browser only
 * previewed), then creates or updates by SKU in one transaction.
 */
export async function importProducts(rows: ImportRow[], options: { updateExisting: boolean; status: "draft" | "active" }): Promise<ImportResult> {
  const { tenant, user } = await getAdminContext();
  if (!Array.isArray(rows) || rows.length > 5000) throw new Error("Import up to 5,000 rows at a time.");
  const plan = planImport(rows.map((r) => ({ line: Number(r.line), raw: r.raw ?? {} })), { status: options.status === "active" ? "active" : "draft" });
  const result: ImportResult = { created: 0, updated: 0, skipped: 0, attention: plan.attention };

  try {
    await withTenant(tenant.id, async (tx: Tx) => {
      const existing = await tx.product.findMany({ where: { sku: { in: plan.ready.map((r) => r.value.sku) } }, select: { id: true, sku: true } });
      const bySku = new Map(existing.map((p) => [p.sku, p.id]));
      const slugs = new Set((await tx.product.findMany({ select: { slug: true } })).map((p) => p.slug));
      const creating = plan.ready.filter((r) => !bySku.has(r.value.sku)).length;
      const limit = productLimitError(planFor(tenant.plan.name), slugs.size, creating);
      if (limit) throw new PlanLimitError(limit);
      for (const { value } of plan.ready) {
        const id = bySku.get(value.sku);
        if (id) {
          if (!options.updateExisting) { result.skipped++; continue; }
          // Keep the existing URL so shared links don't break.
          const { stock, ...data } = toData(value);
          await tx.product.update({ where: { id }, data: { ...data, slug: undefined } });
          await changeStock(tx, { tenantId: tenant.id, productId: id, set: stock, reason: "imported", note: "CSV import", actor: user.name });
          result.updated++;
        } else {
          let slug = value.slug;
          for (let n = 2; slugs.has(slug); n++) slug = `${value.slug}-${n}`;
          slugs.add(slug);
          const { stock, ...data } = toData({ ...value, slug });
          const created = await tx.product.create({ data: { ...data, stock: 0, tenantId: tenant.id } });
          await changeStock(tx, { tenantId: tenant.id, productId: created.id, set: stock, reason: "imported", note: "CSV import", actor: user.name });
          result.created++;
        }
      }
    }, prisma(), { timeout: 60_000 });
  } catch (e) {
    if (e instanceof PlanLimitError) return { ...result, error: e.message };
    throw e;
  }

  updateTag(tags.products(tenant.id));
  return result;
}
