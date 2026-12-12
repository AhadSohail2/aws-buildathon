import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CITIES } from "@/lib/data/cities";
import { getCart } from "@/lib/storefront/cart";
import { getStoreBank, loadStore } from "@/lib/storefront/data";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default function CheckoutPage({ params }: PageProps<"/sites/[host]/checkout">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy />}>
      <Checkout params={params} />
    </Suspense>
  );
}

async function Checkout({ params }: { params: Promise<{ host: string }> }) {
  // Per-request: reads the cart cookie.
  await connection();
  const { host } = await params;
  const { tenant } = await loadStore(host);
  const [cart, bank] = await Promise.all([getCart(tenant), getStoreBank(tenant.id)]);
  return (
    <div className="max-lg:pb-40">
      <CheckoutForm host={host} cart={cart} cities={[...CITIES]} locale={tenant.settings.language} bank={bank} />
    </div>
  );
}
