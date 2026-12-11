import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getCart } from "@/lib/storefront/cart";
import { loadStore } from "@/lib/storefront/data";
import { CartView } from "./cart-view";

export const metadata: Metadata = { title: "Your bag", robots: { index: false } };

export default function CartPage({ params }: PageProps<"/sites/[host]/cart">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy />}>
      <Cart params={params} />
    </Suspense>
  );
}

async function Cart({ params }: { params: Promise<{ host: string }> }) {
  // Per-request: reads the cart cookie.
  await connection();
  const { host } = await params;
  const { tenant } = await loadStore(host);
  const cart = await getCart(tenant);
  return (
    <div className="max-lg:pb-40">
      <CartView host={host} cart={cart} locale={tenant.settings.language} />
    </div>
  );
}
