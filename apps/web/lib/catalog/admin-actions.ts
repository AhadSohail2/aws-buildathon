"use server";

import { withTenant, type Tx } from "@crackastore/db";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminContext } from "../data/tenant";
import type { InventoryReason } from "../data/types";
import { planFor, productLimitError } from "../plans";
import { tags } from "../storefront/data";
import { changeStock } from "./inventory";

/**
 * Catalog changes from the products list and product page. The store comes
 * from the signed-in membership; ids from the browser only ever match rows
 * RLS lets this store see.
 */

export type CatalogResult = { ok: true; message: string } | { ok: false; error: string };

const MAX_BULK = 200;
const cleanIds = (ids: string[]) => [...new Set(ids.map(String).filter((id) => /^[a-z0-9]{8,40}$/i.test(id)))].slice(0, MAX_BULK);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

async function inStore<T>(fn: (tx: Tx, ctx: Awaited<ReturnType<typeof getAdminContext>>) => Promise<T>): Promise<T> {
  const ctx = await getAdminContext();
  const result = await withTenant(ctx.tenant.id, (tx) => fn(tx, ctx));
  updateTag(tags.products(ctx.tenant.id));
  return result;
}

export type ProductBulkOp = "publish" | "draft" | "delete";

export async function bulkProductAction(ids: string[], op: ProductBulkOp): Promise<CatalogResult> {
  const list = cleanIds(ids);
  if (!list.length) return { ok: false, error: "Select products first." };
  return inStore(async (tx) => {
    if (op === "delete") {
      const r = await tx.product.deleteMany({ where: { id: { in: list } } });
      return { ok: true as const, message: `Deleted ${plural(r.count, "product")}. Past orders keep their details.` };
    }
    if (op === "publish" || op === "draft") {
      const r = await tx.product.updateMany({ where: { id: { in: list } }, data: { status: op === "publish" ? "active" : "draft" } });
      return { ok: true as const, message: op === "publish" ? `${plural(r.count, "product")} now live on your store.` : `${plural(r.count, "product")} hidden from your store.` };
    }
    return { ok: false as const, error: "Unknown action" };
  });
}

/** Add (on) or remove a tag on several products. */
export async function bulkProductTag(ids: string[], tag: string, on: boolean): Promise<CatalogResult> {
  const list = cleanIds(ids);
  const t = String(tag ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  if (!list.length) return { ok: false, error: "Select products first." };
  if (!t) return { ok: false, error: "Type a tag." };
  return inStore(async (tx) => {
    const rows = await tx.product.findMany({ where: { id: { in: list } }, select: { id: true, tags: true } });
    for (const p of rows) {
      const next = on ? (p.tags.includes(t) ? p.tags : [...p.tags, t].slice(0, 30)) : p.tags.filter((x) => x !== t);
      if (next !== p.tags) await tx.product.update({ where: { id: p.id }, data: { tags: next } });
    }
    return { ok: true as const, message: `${on ? "Tagged" : "Untagged"} ${plural(rows.length, "product")} “${t}”.` };
  });
}

export async function bulkProductCollection(ids: string[], collection: string): Promise<CatalogResult> {
  const list = cleanIds(ids);
  const c = String(collection ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (!list.length) return { ok: false, error: "Select products first." };
  return inStore(async (tx) => {
    const r = await tx.product.updateMany({ where: { id: { in: list } }, data: { collection: c } });
    return { ok: true as const, message: c ? `Moved ${plural(r.count, "product")} to “${c}”.` : `Removed ${plural(r.count, "product")} from their collection.` };
  });
}

export async function setProductStatus(id: string, status: "active" | "draft"): Promise<CatalogResult> {
  if (status !== "active" && status !== "draft") return { ok: false, error: "Unknown status" };
  return inStore(async (tx) => {
    const r = await tx.product.updateMany({ where: { id: String(id) }, data: { status } });
    if (!r.count) return { ok: false as const, error: "Product not found" };
    return { ok: true as const, message: status === "active" ? "Live on your store." : "Hidden from your store (draft)." };
  });
}

/** Copy a product as a draft with no stock, then open it for editing. */
export async function duplicateProduct(id: string): Promise<void> {
  const newId = await inStore(async (tx, ctx) => {
    const p = await tx.product.findFirst({ where: { id: String(id) } });
    if (!p) throw new Error("Product not found");
    const limit = productLimitError(planFor(ctx.tenant.plan.name), await tx.product.count());
    if (limit) throw new Error(limit);
    // Find a free slug / SKU: "-copy", "-copy-2", …
    for (let n = 1; n < 50; n++) {
      const suffix = n === 1 ? "copy" : `copy-${n}`;
      const slug = `${p.slug}-${suffix}`.slice(0, 80);
      const sku = `${p.sku}-${suffix.toUpperCase()}`.slice(0, 60);
      const taken = await tx.product.findFirst({ where: { OR: [{ slug }, { sku }] }, select: { id: true } });
      if (taken) continue;
      const rest = Object.fromEntries(Object.entries(p).filter(([k]) => !["id", "createdAt", "updatedAt"].includes(k))) as Omit<typeof p, "id" | "createdAt" | "updatedAt">;
      const copy = await tx.product.create({
        data: {
          ...rest, slug, sku, name: `${p.name} (copy)`.slice(0, 120), status: "draft", stock: 0, sold30d: 0, barcode: null,
          art: rest.art ?? {}, colors: rest.colors ?? [], images: rest.images ?? [],
        },
      });
      return copy.id;
    }
    throw new Error("Too many copies of this product");
  });
  redirect(`/admin/products/${newId}?duplicated=1`);
}

const REASONS: InventoryReason[] = ["received", "correction", "damaged", "returned"];

/** Manual stock change from the product page or list, with a reason for the history. */
export async function adjustStock(
  id: string,
  input: { mode: "add" | "remove" | "set"; qty: number; reason: InventoryReason; note?: string },
): Promise<CatalogResult & { stock?: number }> {
  const qty = Number(input.qty);
  if (!Number.isInteger(qty) || qty < 0 || qty > 1_000_000) return { ok: false, error: "Enter a whole number." };
  if (input.mode !== "set" && qty === 0) return { ok: false, error: "Enter how many." };
  if (!REASONS.includes(input.reason)) return { ok: false, error: "Pick a reason." };
  return inStore(async (tx, ctx) => {
    const p = await tx.product.findFirst({ where: { id: String(id) }, select: { stock: true } });
    if (!p) return { ok: false as const, error: "Product not found" };
    if (input.mode === "remove" && qty > p.stock) return { ok: false as const, error: `Only ${p.stock} in stock.` };
    const stock = await changeStock(tx, {
      tenantId: ctx.tenant.id, productId: String(id), reason: input.reason, note: input.note, actor: ctx.user.name,
      ...(input.mode === "set" ? { set: qty } : { delta: input.mode === "add" ? qty : -qty }),
    });
    return { ok: true as const, message: `Stock is now ${stock}.`, stock: stock ?? undefined };
  });
}
