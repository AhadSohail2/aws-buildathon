import type { Product } from "../data/types";
import { t, type Locale } from "../i18n/messages";
import type { ProductSource } from "./blocks";

/**
 * Pure catalog helpers shared by storefront sections (server) and the
 * editor preview (client): collection slugs, product sources, sorting.
 */

export function collectionSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export const isOnSale = (p: Product) => Boolean(p.compareAtPrice && p.compareAtPrice > p.price);

/** Collection names in the catalog (active products only), A–Z. */
export function collectionsOf(products: Product[]): string[] {
  // One entry per slug: "Shawls" and "shawls " are the same collection page.
  const bySlug = new Map<string, string>();
  for (const p of products) {
    const name = p.collection.trim();
    const slug = collectionSlug(name);
    if (p.status === "active" && slug && !bySlug.has(slug)) bySlug.set(slug, name);
  }
  return [...bySlug.values()].sort((a, b) => a.localeCompare(b));
}

const byNewest = (a: Product, b: Product) => b.createdAt.localeCompare(a.createdAt);

export function productsFor(products: Product[], source: ProductSource, collection: string, limit: number): Product[] {
  const active = products.filter((p) => p.status === "active");
  let list: Product[];
  switch (source) {
    case "bestsellers":
      list = [...active].sort((a, b) => b.sold30d - a.sold30d || byNewest(a, b));
      break;
    case "sale":
      list = active.filter(isOnSale).sort(byNewest);
      break;
    case "collection": {
      const slug = collectionSlug(collection);
      list = active.filter((p) => collectionSlug(p.collection) === slug).sort(byNewest);
      break;
    }
    default:
      list = [...active].sort(byNewest);
  }
  return list.slice(0, limit);
}

/** Where "View all" should go for a product source. */
export function sourceHref(source: ProductSource, collection: string): string {
  if (source === "sale") return "/collections/sale";
  if (source === "collection" && collection.trim()) return `/collections/${collectionSlug(collection)}`;
  return "/collections/all";
}

/**
 * Resolve /collections/<slug>: "all", "sale", or a collection name.
 * Returns null when nothing in the catalog uses that slug.
 */
export function resolveCollection(products: Product[], slug: string): { title: string; products: Product[] } | null {
  const active = products.filter((p) => p.status === "active").sort(byNewest);
  if (slug === "all") return { title: "All products", products: active };
  if (slug === "sale") return { title: "Sale", products: active.filter(isOnSale) };
  const match = active.filter((p) => collectionSlug(p.collection) === slug);
  if (!match.length) return null;
  return { title: match[0]!.collection, products: match };
}

export type SortKey = "featured" | "newest" | "price-asc" | "price-desc" | "name";

export const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: "featured", label: "Featured" },
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "name", label: "Name A–Z" },
];

export function sortProducts(products: Product[], sort: SortKey): Product[] {
  const list = [...products];
  switch (sort) {
    case "newest":
      return list.sort(byNewest);
    case "price-asc":
      return list.sort((a, b) => a.price - b.price);
    case "price-desc":
      return list.sort((a, b) => b.price - a.price);
    case "name":
      return list.sort((a, b) => a.name.localeCompare(b.name));
    default:
      return list.sort((a, b) => b.sold30d - a.sold30d || byNewest(a, b));
  }
}

/** Case- and accent-insensitive match on name, collection, tags and description. */
export function searchProducts(products: Product[], query: string): Product[] {
  const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const terms = norm(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return products
    .filter((p) => p.status === "active")
    .map((p) => {
      const name = norm(p.name);
      const hay = `${name} ${norm(p.collection)} ${norm(p.tags.join(" "))} ${norm(p.description)}`;
      if (!terms.every((t) => hay.includes(t))) return null;
      const score = terms.reduce((s, t) => s + (name.includes(t) ? 2 : 1), 0);
      return { p, score };
    })
    .filter((x): x is { p: Product; score: number } => x !== null)
    .sort((a, b) => b.score - a.score || byNewest(a.p, b.p))
    .map((x) => x.p);
}

/** WhatsApp chat link for a stored number like "+92 300 1234567". */
export function whatsappHref(number: string | null | undefined, text?: string): string | null {
  const digits = (number ?? "").replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  const intl = digits.startsWith("0") ? `92${digits.slice(1)}` : digits.length === 10 && digits.startsWith("3") ? `92${digits}` : digits;
  return `https://wa.me/${intl}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

/** Tabs on collection pages: All, each collection, and Sale when something is discounted. */
export function collectionTabs(products: Product[], locale: Locale): Array<{ slug: string; label: string }> {
  return [
    { slug: "all", label: t(locale, "shopAll") },
    ...collectionsOf(products)
      .map((c) => ({ slug: collectionSlug(c), label: c }))
      .filter((c) => c.slug !== "all" && c.slug !== "sale"),
    ...(products.some(isOnSale) ? [{ slug: "sale", label: t(locale, "sale") }] : []),
  ];
}
