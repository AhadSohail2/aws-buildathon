import { SAMPLE_PRODUCTS } from "./sample-products";
import type { Product } from "./types";

/**
 * Legacy / demo product listings.
 *
 * Prefer {@link listProductsForOwner} from `./store-catalog` (shared Karobar DB).
 * This path remains for demos:
 * - STORE_PRODUCTS_URL set: GET that URL; JSON array of `Product` (or `{ products }`).
 *   Optional STORE_API_KEY as Bearer.
 * - Otherwise: the built-in sample catalog.
 */
export async function listProducts(): Promise<Product[]> {
  const url = process.env.STORE_PRODUCTS_URL;
  if (!url) return SAMPLE_PRODUCTS;

  const res = await fetch(url, {
    headers: process.env.STORE_API_KEY
      ? { Authorization: `Bearer ${process.env.STORE_API_KEY}` }
      : undefined,
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Store products request failed (${res.status}).`);
  }
  const json = (await res.json()) as Product[] | { products?: Product[] };
  const items = Array.isArray(json) ? json : json.products ?? [];
  return items.filter(
    (p) => p && p.id && p.name && typeof p.price === "number" && p.imageUrl
  );
}

export async function getProduct(id: string): Promise<Product | null> {
  return (await listProducts()).find((p) => p.id === id) ?? null;
}

/** "Rs 4,500" style price for captions and the image badge. */
export function formatPrice(amount: number, currency: string): string {
  const symbol = currency === "PKR" ? "Rs" : currency;
  return `${symbol} ${Math.round(amount).toLocaleString("en-US")}`;
}
