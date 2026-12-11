"use client";

import { Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import type { Product } from "@/lib/data/types";
import { searchProducts } from "@/lib/storefront/catalog";
import type { StoreDesign } from "@/lib/storefront/design";
import { translator, type Locale } from "@/lib/i18n/messages";
import { ProductCard } from "@/components/storefront/sections";

/** Search runs in the browser over the cached catalog: the page stays static. */
export function SearchView({ products, design, locale }: { products: Product[]; design: StoreDesign; locale: Locale }) {
  const tr = translator(locale);
  const router = useRouter();
  const q = (useSearchParams().get("q") ?? "").slice(0, 100);
  const [draft, setDraft] = useState(q);
  const results = useMemo(() => searchProducts(products, q), [products, q]);

  return (
    <>
      <form
        role="search"
        className="relative mt-5 max-w-2xl"
        onSubmit={(e) => {
          e.preventDefault();
          router.replace(`/search?q=${encodeURIComponent(draft.trim())}`);
        }}
      >
        <label htmlFor="search-page-q" className="sr-only">{tr("searchProducts")}</label>
        <Search aria-hidden className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 opacity-60" />
        <input
          id="search-page-q"
          type="search"
          name="q"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={tr("searchProducts")}
          autoFocus={!q}
          className="store-input h-13 w-full rounded-input border border-ink/20 bg-card ps-12 pe-4 text-md focus:border-ink focus:outline-none"
        />
      </form>
      <p className="mt-6 text-sm opacity-70" aria-live="polite">
        {!q ? tr("searchPrompt") : results.length ? tr("searchResults", { n: results.length, q }) : tr("searchNone", { q })}
      </p>
      {results.length ? (
        <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4">
          {results.map((p) => (
            <li key={p.id}>
              <ProductCard product={p} design={design} locale={locale} headingLevel="h2" />
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
