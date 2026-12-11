/**
 * The Supply Chain app's own product list. It works on its own; when the
 * merchant turns the Store integration on, products can be imported from
 * the Store's catalogue (same database) and keep their stock in step.
 */
import type { Tx } from "@crackastore/db";
import { db, notFound, SupplyError, type SupplyCtx } from "./context";
import { logEvent } from "./events";
import { toPaisa } from "./money";
import { productInput, productUpdate, settingsInput } from "./schemas";

export async function getSettings(tx: Tx, merchantId: string) {
  return (
    (await tx.supplySettings.findUnique({ where: { tenantId: merchantId } })) ??
    tx.supplySettings.create({ data: { tenantId: merchantId } })
  );
}

export async function readSettings(ctx: SupplyCtx) {
  return db(ctx, (tx) => getSettings(tx, ctx.merchantId));
}

export async function updateSettings(ctx: SupplyCtx, input: unknown) {
  const v = settingsInput.parse(input);
  return db(ctx, async (tx) => {
    await getSettings(tx, ctx.merchantId);
    const s = await tx.supplySettings.update({ where: { tenantId: ctx.merchantId }, data: v });
    await logEvent(tx, ctx, { kind: "settings_updated", message: "Updated supply settings", data: v });
    return s;
  });
}

/** Copy stock from linked Store products, so reads show the Store's numbers. */
async function syncFromStore(tx: Tx, merchantId: string) {
  const settings = await getSettings(tx, merchantId);
  if (!settings.storeIntegration) return;
  const linked = await tx.supplyProduct.findMany({
    where: { storeProductId: { not: null } },
    select: { id: true, stock: true, lowStockAt: true, storeProduct: { select: { stock: true, lowStockAt: true } } },
  });
  for (const p of linked) {
    if (p.storeProduct && (p.storeProduct.stock !== p.stock || p.storeProduct.lowStockAt !== p.lowStockAt)) {
      await tx.supplyProduct.update({
        where: { id: p.id },
        data: { stock: p.storeProduct.stock, lowStockAt: p.storeProduct.lowStockAt },
      });
    }
  }
}

export async function listProducts(ctx: SupplyCtx) {
  return db(ctx, async (tx) => {
    await syncFromStore(tx, ctx.merchantId);
    return tx.supplyProduct.findMany({
      orderBy: { name: "asc" },
      include: { suppliers: { include: { supplier: { select: { id: true, name: true, city: true } } } } },
    });
  });
}

export async function getProduct(ctx: SupplyCtx, productId: string) {
  const p = await db(ctx, (tx) =>
    tx.supplyProduct.findUnique({
      where: { id: productId },
      include: { suppliers: { include: { supplier: true } } },
    }),
  );
  if (!p) throw notFound("Product");
  return p;
}

export async function addProduct(ctx: SupplyCtx, input: unknown) {
  const v = productInput.parse(input);
  if (v.targetPrice != null && v.maxPrice != null && v.maxPrice < v.targetPrice) {
    throw new SupplyError("Max price must be at least the target price");
  }
  return db(ctx, async (tx) => {
    const p = await tx.supplyProduct.create({
      data: {
        tenantId: ctx.merchantId,
        name: v.name,
        variant: v.variant,
        sku: v.sku,
        stock: v.stock,
        lowStockAt: v.lowStockAt,
        reorderQty: v.reorderQty,
        targetPrice: v.targetPrice != null ? toPaisa(v.targetPrice) : null,
        maxPrice: v.maxPrice != null ? toPaisa(v.maxPrice) : null,
      },
    });
    await logEvent(tx, ctx, { kind: "product_added", message: `Added product ${p.name}` });
    return p;
  });
}

export async function updateProduct(ctx: SupplyCtx, productId: string, input: unknown) {
  const v = productUpdate.parse(input);
  return db(ctx, async (tx) => {
    const found = await tx.supplyProduct.findUnique({ where: { id: productId }, select: { id: true } });
    if (!found) throw notFound("Product");
    return tx.supplyProduct.update({
      where: { id: productId },
      data: {
        ...v,
        targetPrice: v.targetPrice != null ? toPaisa(v.targetPrice) : undefined,
        maxPrice: v.maxPrice != null ? toPaisa(v.maxPrice) : undefined,
      },
    });
  });
}

/** Products at or below their low-stock level. */
export async function getLowStockProducts(ctx: SupplyCtx) {
  const products = await listProducts(ctx);
  return products.filter((p) => p.stock <= p.lowStockAt);
}

/** Store products not yet in the supply list (integration on only). */
export async function listImportableStoreProducts(ctx: SupplyCtx) {
  return db(ctx, async (tx) => {
    const settings = await getSettings(tx, ctx.merchantId);
    if (!settings.storeIntegration) return [];
    const linked = await tx.supplyProduct.findMany({ where: { storeProductId: { not: null } }, select: { storeProductId: true } });
    const taken = new Set(linked.map((l) => l.storeProductId));
    const products = await tx.product.findMany({
      select: { id: true, name: true, sku: true, stock: true, lowStockAt: true, costPrice: true },
      orderBy: { name: "asc" },
    });
    return products.filter((p) => !taken.has(p.id));
  });
}

/** Link a Store product into the supply list (creates or returns it). */
export async function importStoreProduct(tx: Tx, ctx: SupplyCtx, storeProductId: string) {
  const settings = await getSettings(tx, ctx.merchantId);
  if (!settings.storeIntegration) throw new SupplyError("The Store integration is off", 409, "integration_off");
  const existing = await tx.supplyProduct.findFirst({ where: { storeProductId } });
  if (existing) return existing;
  const sp = await tx.product.findUnique({
    where: { id: storeProductId },
    select: { id: true, name: true, sku: true, stock: true, lowStockAt: true, costPrice: true },
  });
  if (!sp) throw notFound("Store product");
  const created = await tx.supplyProduct.create({
    data: {
      tenantId: ctx.merchantId,
      name: sp.name,
      sku: sp.sku,
      stock: sp.stock,
      lowStockAt: sp.lowStockAt,
      storeProductId: sp.id,
      // The Store's cost price is a sensible ceiling for supplier quotes.
      maxPrice: sp.costPrice ?? null,
      targetPrice: sp.costPrice != null ? Math.round(sp.costPrice * 0.9) : null,
    },
  });
  await logEvent(tx, ctx, { kind: "product_imported", message: `Imported ${sp.name} from the Store` });
  return created;
}

export async function importStoreProducts(ctx: SupplyCtx, storeProductIds: string[]) {
  return db(ctx, async (tx) => {
    const out = [];
    for (const id of storeProductIds) out.push(await importStoreProduct(tx, ctx, id));
    return out;
  });
}

/** Find a product by Supply id, or by Store id (importing it when integrated). */
export async function resolveProduct(tx: Tx, ctx: SupplyCtx, productId: string) {
  const own = await tx.supplyProduct.findUnique({ where: { id: productId } });
  if (own) return own;
  const linked = await tx.supplyProduct.findFirst({ where: { storeProductId: productId } });
  if (linked) return linked;
  const settings = await getSettings(tx, ctx.merchantId);
  if (settings.storeIntegration) return importStoreProduct(tx, ctx, productId);
  throw notFound("Product");
}
