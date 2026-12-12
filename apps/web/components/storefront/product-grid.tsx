"use client";

import { Toggle, cx } from "@crackastore/ui";
import { useMemo, useState } from "react";
import type { Product } from "@/lib/data/types";
import { SORT_OPTIONS, sortProducts, type SortKey } from "@/lib/storefront/catalog";
import type { StoreDesign } from "@/lib/storefront/design";
import { translator, type Locale } from "@/lib/i18n/messages";
import { ProductCard } from "./product-card";

/**
 * Collection grid with sorting and an in-stock filter, done in the browser
 * so the page itself stays static and cached.
 */
const COLS = { "2": "@3xl:grid-cols-2", "3": "@3xl:grid-cols-3", "4": "@3xl:grid-cols-3 @5xl:grid-cols-4" } as const;

export function ProductGrid({
  products,
  design,
  locale,
  columns = "4",
  toolbar = true,
  showStock = false,
  showCod = false,
}: {
  products: Product[];
  design: StoreDesign;
  locale: Locale;
  columns?: "2" | "3" | "4";
  toolbar?: boolean;
  showStock?: boolean;
  showCod?: boolean;
}) {
  const tr = translator(locale);
  const [sort, setSort] = useState<SortKey>("featured");
  const [inStock, setInStock] = useState(false);
  const list = useMemo(() => sortProducts(inStock ? products.filter((p) => p.stock > 0) : products, sort), [products, sort, inStock]);

  return (
    <>
      {toolbar ? (
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-ink/10 py-3">
        <p className="text-sm opacity-70" aria-live="polite">{tr("productsCount", { n: list.length })}</p>
        <div className="flex flex-wrap items-center gap-4">
          <Toggle checked={inStock} onCheckedChange={setInStock} label={tr("inStockOnly")} />
          <label className="flex items-center gap-2 text-sm">
            <span className="opacity-70">{tr("sortBy")}</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="store-input h-9 rounded-input border border-ink/20 bg-card px-2.5 text-sm font-medium focus:border-ink focus:outline-none"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>
        </div>
      </div>
      ) : null}
      {list.length ? (
        <ul className={cx("mt-6 grid grid-cols-2 gap-x-4 gap-y-8 @3xl:gap-x-6", COLS[columns])}>
          {list.map((p) => (
            <li key={p.id}>
              <ProductCard product={p} design={design} locale={locale} headingLevel="h2" showStock={showStock} showCod={showCod} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-16 text-center text-md opacity-70">{tr("noProducts")}</p>
      )}
    </>
  );
}
