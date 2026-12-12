import { Prisma, withTenant, type InventoryReason, type ProductStatus, type Tx } from "@crackastore/db";
import { changeStock } from "./inventory";
import { toJson } from "./json";
import { planFor, productLimitError } from "./plans";

const CREAM = "#DAD7C8";
const DEFAULT_BASE = "#2D6A6A";

/** Manual stock reasons allowed from the product page / WhatsApp agent. */
export const MANUAL_STOCK_REASONS = ["received", "correction", "damaged", "returned"] as const;
export type ManualStockReason = (typeof MANUAL_STOCK_REASONS)[number];

export type CatalogWriteResult =
  | { ok: true; message: string }
  | { ok: false; error: string };

export type ArchiveCatalogResult =
  | { ok: true; message: string; alreadyHidden: boolean; sku: string }
  | { ok: false; error: string };

export type AdjustStockResult = CatalogWriteResult & { stock?: number };

export type CreateCatalogResult =
  | {
      ok: true;
      message: string;
      sku: string;
      name: string;
      status: ProductStatus;
      stock: number;
      price: number;
    }
  | { ok: false; error: string };

export type UpdateCatalogResult =
  | {
      ok: true;
      message: string;
      sku: string;
      changes: Record<string, { from: string | number; to: string | number }>;
    }
  | { ok: false; error: string };

function isManualStockReason(r: string): r is ManualStockReason {
  return (MANUAL_STOCK_REASONS as readonly string[]).includes(r);
}

/** URL slug from a product name (same rules as the admin form). */
export function slugifyProductName(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** Derive a SKU from a name when the merchant does not supply one. */
export function deriveSkuFromName(name: string): string {
  const base = name
    .toUpperCase()
    .normalize("NFKD")
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
  const sku = base || "PRODUCT";
  return /^[A-Z0-9]/.test(sku) ? sku : `P-${sku}`.slice(0, 40);
}

function isValidSku(sku: string): boolean {
  return /^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(sku);
}

async function uniqueSku(tx: Tx, preferred: string): Promise<string> {
  let candidate = preferred.slice(0, 40);
  if (!isValidSku(candidate)) candidate = deriveSkuFromName(preferred);
  for (let n = 0; n < 50; n++) {
    const sku = n === 0 ? candidate : `${candidate.slice(0, 36)}-${n + 1}`.slice(0, 40);
    const taken = await tx.product.findFirst({ where: { sku }, select: { id: true } });
    if (!taken) return sku;
  }
  throw new Error("Could not allocate a free SKU");
}

async function uniqueSlug(tx: Tx, preferred: string): Promise<string> {
  let base = slugifyProductName(preferred) || "product";
  for (let n = 0; n < 50; n++) {
    const slug = n === 0 ? base : `${base.slice(0, 76)}-${n + 1}`.slice(0, 80);
    const taken = await tx.product.findFirst({ where: { slug }, select: { id: true } });
    if (!taken) return slug;
  }
  throw new Error("Could not allocate a free product URL");
}

async function findProductBySku(tx: Tx, sku: string) {
  const clean = sku.trim().toUpperCase();
  if (!clean) return null;
  return tx.product.findFirst({ where: { sku: clean } });
}

function defaultArtJson() {
  return {
    art: toJson({ base: DEFAULT_BASE, stripe: CREAM }),
    colors: toJson([]),
  };
}

/**
 * Create a catalog product (agent / shared API). Money is integer paisa.
 * No images. Opening stock goes through changeStock with reason "received".
 */
export async function createCatalogProduct(
  tenantId: string,
  input: {
    name: string;
    /** Price in paisa. */
    price: number;
    sku?: string;
    description?: string;
    /** Opening stock; default 0. */
    stock?: number;
    status?: ProductStatus;
    actor?: string | null;
  },
): Promise<CreateCatalogResult> {
  const name = String(input.name ?? "").trim();
  if (name.length < 2 || name.length > 120) {
    return { ok: false, error: "Give the product a name (2–120 characters)." };
  }
  if (!Number.isInteger(input.price) || input.price <= 0) {
    return { ok: false, error: "Enter a price greater than zero." };
  }
  const opening = input.stock ?? 0;
  if (!Number.isInteger(opening) || opening < 0 || opening > 1_000_000) {
    return { ok: false, error: "Stock must be a whole number." };
  }
  const status: ProductStatus = input.status === "active" ? "active" : "draft";
  const description = String(input.description ?? "").trim().slice(0, 5000);
  const requestedSku = input.sku?.trim().toUpperCase();
  if (requestedSku && !isValidSku(requestedSku)) {
    return { ok: false, error: "SKU: letters, numbers, dots or dashes (max 40)." };
  }

  try {
    return await withTenant(tenantId, async (tx) => {
      const tenant = await tx.tenant.findUnique({ where: { id: tenantId }, select: { planName: true } });
      if (!tenant) return { ok: false as const, error: "Store not found" };
      const limit = productLimitError(planFor(tenant.planName), await tx.product.count());
      if (limit) return { ok: false as const, error: limit };

      const sku = requestedSku
        ? await (async () => {
            const taken = await tx.product.findFirst({ where: { sku: requestedSku }, select: { id: true } });
            if (taken) throw new SkuTakenError();
            return requestedSku;
          })()
        : await uniqueSku(tx, deriveSkuFromName(name));
      const slug = await uniqueSlug(tx, name);
      const { art, colors } = defaultArtJson();
      const created = await tx.product.create({
        data: {
          tenantId,
          name,
          slug,
          sku,
          description,
          status,
          price: input.price,
          stock: 0,
          lowStockAt: 10,
          weightGrams: 500,
          variantCount: 1,
          art,
          colors,
          sizes: [],
          tags: [],
          collection: "",
          images: toJson([]),
        },
      });
      const stock = await changeStock(tx, {
        tenantId,
        productId: created.id,
        set: opening,
        reason: "received",
        note: "Opening stock",
        actor: input.actor ?? null,
      });
      return {
        ok: true as const,
        message: status === "active" ? "Product created and live on your store." : "Product created as a draft.",
        sku,
        name,
        status,
        stock: stock ?? 0,
        price: input.price,
      };
    });
  } catch (e) {
    if (e instanceof SkuTakenError) return { ok: false, error: "Another product already uses this SKU." };
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { ok: false, error: "Another product already uses this SKU or URL." };
    }
    throw e;
  }
}

class SkuTakenError extends Error {}

/** Update fields on a product identified by SKU. Does not change stock. */
export async function updateCatalogProduct(
  tenantId: string,
  sku: string,
  patch: {
    name?: string;
    /** Price in paisa. */
    price?: number;
    description?: string;
    lowStockAt?: number;
    status?: ProductStatus;
  },
): Promise<UpdateCatalogResult> {
  const keys = Object.keys(patch).filter((k) => patch[k as keyof typeof patch] !== undefined);
  if (!keys.length) return { ok: false, error: "Nothing to update." };

  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (name.length < 2 || name.length > 120) {
      return { ok: false, error: "Give the product a name (2–120 characters)." };
    }
  }
  if (patch.price !== undefined && (!Number.isInteger(patch.price) || patch.price <= 0)) {
    return { ok: false, error: "Enter a price greater than zero." };
  }
  if (patch.lowStockAt !== undefined && (!Number.isInteger(patch.lowStockAt) || patch.lowStockAt < 0)) {
    return { ok: false, error: "Low-stock threshold must be a whole number." };
  }
  if (patch.status !== undefined && patch.status !== "active" && patch.status !== "draft") {
    return { ok: false, error: "Status is draft or active." };
  }

  return withTenant(tenantId, async (tx) => {
    const p = await findProductBySku(tx, sku);
    if (!p) return { ok: false as const, error: "Product not found" };

    const data: {
      name?: string;
      price?: number;
      description?: string;
      lowStockAt?: number;
      status?: ProductStatus;
    } = {};
    const changes: Record<string, { from: string | number; to: string | number }> = {};

    if (patch.name !== undefined) {
      const name = patch.name.trim();
      if (name !== p.name) {
        data.name = name;
        changes.name = { from: p.name, to: name };
      }
    }
    if (patch.price !== undefined && patch.price !== p.price) {
      data.price = patch.price;
      changes.price = { from: p.price, to: patch.price };
    }
    if (patch.description !== undefined) {
      const description = patch.description.trim().slice(0, 5000);
      if (description !== p.description) {
        data.description = description;
        changes.description = { from: p.description, to: description };
      }
    }
    if (patch.lowStockAt !== undefined && patch.lowStockAt !== p.lowStockAt) {
      data.lowStockAt = patch.lowStockAt;
      changes.lowStockAt = { from: p.lowStockAt, to: patch.lowStockAt };
    }
    if (patch.status !== undefined && patch.status !== p.status) {
      data.status = patch.status;
      changes.status = { from: p.status, to: patch.status };
    }

    if (!Object.keys(data).length) {
      return { ok: true as const, message: "No changes.", sku: p.sku, changes: {} };
    }

    await tx.product.update({ where: { id: p.id }, data });
    return {
      ok: true as const,
      message: "Product updated.",
      sku: p.sku,
      changes,
    };
  });
}

/**
 * Soft-hide a product by setting status to draft. Stock is unchanged.
 * Already-draft products return alreadyHidden without treating it as an error.
 */
export async function archiveCatalogProduct(tenantId: string, sku: string): Promise<ArchiveCatalogResult> {
  return withTenant(tenantId, async (tx) => {
    const p = await findProductBySku(tx, sku);
    if (!p) return { ok: false as const, error: "Product not found" };
    if (p.status === "draft") {
      return {
        ok: true as const,
        alreadyHidden: true,
        sku: p.sku,
        message: "Already hidden from your store (draft).",
      };
    }
    await tx.product.update({ where: { id: p.id }, data: { status: "draft" } });
    return {
      ok: true as const,
      alreadyHidden: false,
      sku: p.sku,
      message: "Hidden from your store (draft). Stock kept.",
    };
  });
}

/** Set active/draft by product id (admin UI). */
export async function setCatalogProductStatus(
  tenantId: string,
  productId: string,
  status: ProductStatus,
): Promise<CatalogWriteResult> {
  if (status !== "active" && status !== "draft") return { ok: false, error: "Unknown status" };
  return withTenant(tenantId, async (tx) => {
    const r = await tx.product.updateMany({ where: { id: String(productId) }, data: { status } });
    if (!r.count) return { ok: false as const, error: "Product not found" };
    return {
      ok: true as const,
      message: status === "active" ? "Live on your store." : "Hidden from your store (draft).",
    };
  });
}

/**
 * Manual stock change. Identify by productId (admin UI) or sku (agent).
 * Reasons limited to the product-page allowlist.
 */
export async function adjustCatalogStock(
  tenantId: string,
  input: {
    productId?: string;
    sku?: string;
    mode: "add" | "remove" | "set";
    qty: number;
    reason: InventoryReason | ManualStockReason;
    note?: string;
    actor?: string | null;
  },
): Promise<AdjustStockResult> {
  const qty = Number(input.qty);
  if (!Number.isInteger(qty) || qty < 0 || qty > 1_000_000) {
    return { ok: false, error: "Enter a whole number." };
  }
  if (input.mode !== "set" && qty === 0) return { ok: false, error: "Enter how many." };
  if (!isManualStockReason(input.reason)) return { ok: false, error: "Pick a reason." };
  if (!input.productId && !input.sku) return { ok: false, error: "Product not found" };

  return withTenant(tenantId, async (tx) => {
    const p = input.productId
      ? await tx.product.findFirst({ where: { id: String(input.productId) }, select: { id: true, stock: true } })
      : await findProductBySku(tx, String(input.sku)).then((row) =>
          row ? { id: row.id, stock: row.stock } : null,
        );
    if (!p) return { ok: false as const, error: "Product not found" };
    if (input.mode === "remove" && qty > p.stock) {
      return { ok: false as const, error: `Only ${p.stock} in stock.` };
    }
    const stock = await changeStock(tx, {
      tenantId,
      productId: p.id,
      reason: input.reason,
      note: input.note,
      actor: input.actor ?? null,
      ...(input.mode === "set" ? { set: qty } : { delta: input.mode === "add" ? qty : -qty }),
    });
    return { ok: true as const, message: `Stock is now ${stock}.`, stock: stock ?? undefined };
  });
}
