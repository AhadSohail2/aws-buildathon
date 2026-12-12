import { prisma, withTenant } from "@crackastore/db";
import type { Product } from "./types";

type ProductImage = { key: string; width?: number; height?: number; alt?: string };

/**
 * Absolute URL for a store product image served by the platform web app.
 * Instagram rendering and Evolution need a fetchable http(s) URL, not `/media/...`.
 */
export function absoluteMediaUrl(key: string, width: 400 | 800 | 1200 = 800): string {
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

/** Owner membership for this Karobar user, if any (first store by createdAt). */
export async function resolveOwnerTenantId(userId: string): Promise<string | null> {
  const membership = await prisma().membership.findFirst({
    where: { userId, role: "owner" },
    orderBy: { createdAt: "asc" },
    select: { tenantId: true },
  });
  return membership?.tenantId ?? null;
}

/**
 * Active products for the user's owned store that have at least one photo.
 * Prices are in major units (rupees). Skips drafts and image-less rows.
 */
export async function listProductsForOwner(userId: string): Promise<Product[]> {
  const tenantId = await resolveOwnerTenantId(userId);
  if (!tenantId) return [];

  const tenant = await prisma().tenant.findUnique({
    where: { id: tenantId },
    select: { currency: true },
  });
  const currency = tenant?.currency?.trim() || "PKR";

  const rows = await withTenant(tenantId, (tx) =>
    tx.product.findMany({
      where: { status: "active" },
      select: {
        id: true,
        name: true,
        price: true,
        compareAtPrice: true,
        description: true,
        collection: true,
        images: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  );

  const products: Product[] = [];
  for (const row of rows) {
    const first = parseImages(row.images)[0];
    if (!first) continue;
    products.push({
      id: row.id,
      name: row.name,
      price: row.price / 100,
      currency,
      imageUrl: absoluteMediaUrl(first.key, 800),
      description: row.description?.trim() || undefined,
      category: row.collection?.trim() || undefined,
      compareAtPrice:
        row.compareAtPrice != null ? row.compareAtPrice / 100 : undefined,
    });
  }
  return products;
}

export async function getProductForOwner(
  userId: string,
  productId: string,
): Promise<Product | null> {
  const products = await listProductsForOwner(userId);
  return products.find((p) => p.id === productId) ?? null;
}
