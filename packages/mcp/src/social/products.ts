import { prisma, withTenant } from "@crackastore/db";
import { searchShopProducts } from "@crackastore/store";
import type { SocialDraftProduct } from "./client";

type ProductImage = { key: string };

function absoluteMediaUrl(key: string, width: 400 | 800 | 1200 = 800): string {
  const base = (
    process.env.BETTER_AUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
  return `${base}/media/${key}-${width}.webp`;
}

function parseImages(raw: unknown): ProductImage[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is ProductImage =>
      !!item &&
      typeof item === "object" &&
      typeof (item as ProductImage).key === "string" &&
      (item as ProductImage).key.length > 0,
  );
}

async function tenantCurrency(storeId: string): Promise<string> {
  const tenant = await prisma().tenant.findUnique({
    where: { id: storeId },
    select: { currency: true },
  });
  return tenant?.currency?.trim() || "PKR";
}

async function loadActiveProduct(
  storeId: string,
  productId: string,
): Promise<SocialDraftProduct | null> {
  const currency = await tenantCurrency(storeId);
  const row = await withTenant(storeId, (tx) =>
    tx.product.findFirst({
      where: { id: productId, status: "active" },
      select: {
        id: true,
        name: true,
        price: true,
        compareAtPrice: true,
        description: true,
        collection: true,
        images: true,
      },
    }),
  );
  if (!row) return null;
  const first = parseImages(row.images)[0];
  if (!first) {
    return {
      id: row.id,
      name: row.name,
      price: row.price / 100,
      currency,
      imageUrl: "",
      description: row.description?.trim() || undefined,
      category: row.collection?.trim() || undefined,
      compareAtPrice:
        row.compareAtPrice != null ? row.compareAtPrice / 100 : undefined,
    };
  }
  return {
    id: row.id,
    name: row.name,
    price: row.price / 100,
    currency,
    imageUrl: absoluteMediaUrl(first.key, 800),
    description: row.description?.trim() || undefined,
    category: row.collection?.trim() || undefined,
    compareAtPrice:
      row.compareAtPrice != null ? row.compareAtPrice / 100 : undefined,
  };
}

export type ResolveProductResult =
  | { status: "found"; product: SocialDraftProduct }
  | { status: "no_image"; productName: string }
  | { status: "not_found"; query: string }
  | { status: "ambiguous"; names: string[] };

/** Resolve a product name/SKU to a Social Sync draft payload for this store. */
export async function resolveStoreProductForPost(
  storeId: string,
  productName: string,
): Promise<ResolveProductResult> {
  const query = productName.trim();
  if (!query) return { status: "not_found", query: productName };

  const search = await searchShopProducts(storeId, query);
  const candidates = search.exact
    ? [search.exact]
    : search.matches.length > 0
      ? search.matches
      : [];

  if (candidates.length === 0) {
    return { status: "not_found", query };
  }
  if (candidates.length > 1) {
    return { status: "ambiguous", names: candidates.slice(0, 5).map((p) => p.name) };
  }

  const product = await loadActiveProduct(storeId, candidates[0]!.id);
  if (!product) return { status: "not_found", query };
  if (!product.imageUrl) {
    return { status: "no_image", productName: product.name };
  }
  return { status: "found", product };
}
