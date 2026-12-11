import Link from "next/link";
import { storeButtonClass } from "@/components/storefront/store-button";

/** Store 404, shown inside the store's own header and footer. */
export default function StoreNotFound() {
  return (
    <section className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <p className="font-mono text-sm opacity-60">404</p>
      <h1 className="text-3xl font-semibold">Page not found</h1>
      <p className="opacity-75">We couldn’t find what you were looking for. It may have sold out or moved.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/" className={storeButtonClass("solid", false)}>Back to the store</Link>
        <Link href="/collections/all" className={storeButtonClass("outline", false)}>Browse all products</Link>
      </div>
    </section>
  );
}
