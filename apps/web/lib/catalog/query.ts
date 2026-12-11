import type { ProductFilter, ProductSort, ProductView } from "../data/types";

export const PRODUCTS_PER_PAGE = 50;

export const PRODUCT_VIEWS: Array<{ id: ProductView; label: string }> = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "draft", label: "Draft" },
  { id: "low", label: "Low stock" },
  { id: "out", label: "Out of stock" },
];

export const PRODUCT_SORTS: Array<{ id: ProductSort; label: string }> = [
  { id: "newest", label: "Newest first" },
  { id: "oldest", label: "Oldest first" },
  { id: "name", label: "Name A–Z" },
  { id: "best", label: "Best selling" },
  { id: "price_desc", label: "Price: high to low" },
  { id: "price_asc", label: "Price: low to high" },
  { id: "stock_asc", label: "Stock: low to high" },
  { id: "stock_desc", label: "Stock: high to low" },
];

export interface ProductsQuery extends ProductFilter {
  page?: number;
}

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parseProductsQuery(sp: Params): ProductsQuery {
  const view = one(sp.view);
  const sort = one(sp.sort);
  const q = one(sp.q)?.trim().slice(0, 100);
  const collection = one(sp.collection)?.trim().slice(0, 80);
  const page = Number(one(sp.page));
  return {
    view: PRODUCT_VIEWS.some((v) => v.id === view) ? (view as ProductView) : "all",
    sort: PRODUCT_SORTS.some((s) => s.id === sort) ? (sort as ProductSort) : "newest",
    q: q || undefined,
    collection: collection || undefined,
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

export function productsHref(query: ProductsQuery, patch: Partial<ProductsQuery> = {}): string {
  const next = { ...query, ...patch };
  if (!("page" in patch)) next.page = 1;
  const p = new URLSearchParams();
  if (next.view && next.view !== "all") p.set("view", next.view);
  if (next.q) p.set("q", next.q);
  if (next.collection) p.set("collection", next.collection);
  if (next.sort && next.sort !== "newest") p.set("sort", next.sort);
  if (next.page && next.page > 1) p.set("page", String(next.page));
  const s = p.toString();
  return s ? `/admin/products?${s}` : "/admin/products";
}

export const hasProductFilters = (q: ProductsQuery) => Boolean(q.q || q.collection);

/** Stock state used for colours and labels across the admin. */
export function stockState(p: { stock: number; lowStockAt: number }): "out" | "low" | "ok" {
  if (p.stock <= 0) return "out";
  return p.stock <= p.lowStockAt ? "low" : "ok";
}
