import { withTenant, type Tx } from "@crackastore/db";
import { fromJson } from "./json";

export type ShopProductColor = { name: string; hex?: string };

export type ShopProduct = {
  id: string;
  name: string;
  sku: string;
  /** Paisa. */
  price: number;
  stock: number;
  /** Short blurb for WhatsApp (≤120 chars). */
  description: string;
  colors: ShopProductColor[];
  sizes: string[];
};

export type SearchShopProductsResult = {
  /** Case-insensitive exact name or SKU match (active only). */
  exact: ShopProduct | null;
  /** Active products matching contains on name/sku/collection/tags. */
  matches: ShopProduct[];
  /**
   * Token-scored active in-stock suggestions when exact and matches are empty.
   * Never includes drafts or zero-stock rows.
   */
  suggestions: ShopProduct[];
};

const STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "i",
  "me",
  "my",
  "want",
  "need",
  "please",
  "pls",
  "order",
  "buy",
  "get",
  "do",
  "hai",
  "hain",
  "ka",
  "ki",
  "ke",
  "ko",
  "se",
  "aur",
  "ek",
  "aik",
  "mujhe",
  "mera",
  "meri",
  "chahiye",
  "chahye",
  "karna",
  "kardo",
  "krdo",
  "bhejo",
  "bhej",
  "yaar",
  "yr",
]);

const DESCRIPTION_MAX = 120;
const CATALOG_CAP = 200;

function truncateDescription(text: string): string {
  const value = text.replace(/\s+/g, " ").trim();
  if (value.length <= DESCRIPTION_MAX) return value;
  return `${value.slice(0, DESCRIPTION_MAX - 1).trimEnd()}…`;
}

function toShopProduct(p: {
  id: string;
  name: string;
  sku: string;
  price: number;
  stock: number;
  description: string;
  colors: unknown;
  sizes: string[];
}): ShopProduct {
  const colors = (fromJson<ShopProductColor[]>(p.colors) ?? [])
    .filter((c) => c?.name)
    .map((c) => ({ name: c.name, hex: c.hex }));
  return {
    id: p.id,
    name: p.name,
    sku: p.sku,
    price: p.price,
    stock: p.stock,
    description: truncateDescription(p.description ?? ""),
    colors,
    sizes: p.sizes ?? [],
  };
}

const productSelect = {
  id: true,
  name: true,
  sku: true,
  price: true,
  stock: true,
  description: true,
  colors: true,
  sizes: true,
} as const;

/** Visible for unit tests — strips stopwords used in customer product phrases. */
export function tokenizeShopQuery(query: string): string[] {
  return query
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9\u0600-\u06ff]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

/** Visible for unit tests — higher score when terms hit the product name. */
export function scoreShopProduct(
  product: { name: string; sku: string; collection: string; tags: string[]; description: string },
  terms: string[],
): number {
  const name = product.name.toLowerCase();
  const hay = `${name} ${product.sku.toLowerCase()} ${product.collection.toLowerCase()} ${product.tags.join(" ").toLowerCase()} ${product.description.toLowerCase()}`;
  let score = 0;
  for (const term of terms) {
    if (!hay.includes(term)) return 0;
    score += name.includes(term) ? 3 : 1;
  }
  return score;
}

/**
 * Shop-facing product search for the WhatsApp customer order flow.
 * Only active products. Does not replace admin checkStock (which includes drafts).
 */
export async function searchShopProductsTx(
  tx: Tx,
  query: string,
  take = 5,
): Promise<SearchShopProductsResult> {
  const limit = Math.min(Math.max(take, 1), 10);
  const q = query.trim();
  if (!q) return { exact: null, matches: [], suggestions: [] };

  const exactRows = await tx.product.findMany({
    where: {
      status: "active",
      OR: [
        { name: { equals: q, mode: "insensitive" } },
        { sku: { equals: q, mode: "insensitive" } },
      ],
    },
    orderBy: [{ stock: "desc" }, { name: "asc" }],
    take: 1,
    select: productSelect,
  });
  const exact = exactRows[0] ? toShopProduct(exactRows[0]) : null;

  const containsRows = await tx.product.findMany({
    where: {
      status: "active",
      ...(exact ? { id: { not: exact.id } } : {}),
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { sku: { contains: q, mode: "insensitive" } },
        { collection: { contains: q, mode: "insensitive" } },
        { tags: { has: q } },
      ],
    },
    orderBy: [{ stock: "desc" }, { name: "asc" }],
    take: limit,
    select: productSelect,
  });
  const matches = containsRows.map(toShopProduct);

  if (exact || matches.length) {
    return { exact, matches, suggestions: [] };
  }

  const terms = tokenizeShopQuery(q);
  if (!terms.length) return { exact: null, matches: [], suggestions: [] };

  const catalog = await tx.product.findMany({
    where: { status: "active", stock: { gt: 0 } },
    orderBy: [{ sold30d: "desc" }, { name: "asc" }],
    take: CATALOG_CAP,
    select: {
      ...productSelect,
      collection: true,
      tags: true,
      sold30d: true,
    },
  });

  const suggestions = catalog
    .map((p) => ({ product: toShopProduct(p), score: scoreShopProduct(p, terms) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name))
    .slice(0, limit)
    .map((x) => x.product);

  return { exact: null, matches: [], suggestions };
}

export async function searchShopProducts(
  tenantId: string,
  query: string,
  take = 5,
): Promise<SearchShopProductsResult> {
  return withTenant(tenantId, (tx) => searchShopProductsTx(tx, query, take));
}

/**
 * Active in-stock products for a short WhatsApp catalog.
 * Ordered by recent sales, then name. Capped at 10.
 */
export async function listInStockProductsTx(tx: Tx, take = 5): Promise<ShopProduct[]> {
  const limit = Math.min(Math.max(take, 1), 10);
  const rows = await tx.product.findMany({
    where: { status: "active", stock: { gt: 0 } },
    orderBy: [{ sold30d: "desc" }, { name: "asc" }],
    take: limit,
    select: productSelect,
  });
  return rows.map(toShopProduct);
}

export async function listInStockProducts(tenantId: string, take = 5): Promise<ShopProduct[]> {
  return withTenant(tenantId, (tx) => listInStockProductsTx(tx, take));
}
