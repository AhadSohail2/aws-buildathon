import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { listProducts } from "@/lib/products/source";
import { listProductsForOwner } from "@/lib/products/store-catalog";

/**
 * GET /api/products: active products with photos from the signed-in user's
 * owned Karobar store. Falls back to STORE_PRODUCTS_URL / sample catalog when
 * they have no store membership yet (demos).
 */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const storeProducts = await listProductsForOwner(session.user.id);
    if (storeProducts.length > 0) {
      return NextResponse.json({ products: storeProducts, source: "store" });
    }

    const products = await listProducts();
    return NextResponse.json({
      products,
      source: process.env.STORE_PRODUCTS_URL ? "store_url" : "sample",
    });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
