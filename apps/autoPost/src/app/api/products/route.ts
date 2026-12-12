import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { listProducts } from "@/lib/products/source";

/** GET /api/products: product listings from the Store app (or the demo catalog). */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const products = await listProducts();
    return NextResponse.json({
      products,
      source: process.env.STORE_PRODUCTS_URL ? "store" : "sample",
    });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
