"use client";

import { FilterTabs, Select, cx } from "@crackastore/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { SearchBox } from "@/components/admin/search-box";
import type { ProductSort, ProductView } from "@/lib/data/types";
import { PRODUCT_SORTS, PRODUCT_VIEWS, hasProductFilters, productsHref, type ProductsQuery } from "@/lib/catalog/query";

export function ProductsFilters({ query, counts, collections }: { query: ProductsQuery; counts: Record<ProductView, number>; collections: string[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const go = (patch: Partial<ProductsQuery>) => startTransition(() => router.replace(productsHref(query, patch), { scroll: false }));

  return (
    <div className={cx("flex flex-col gap-4 transition-opacity", pending && "opacity-70")} aria-busy={pending || undefined}>
      <FilterTabs
        label="Product status"
        tabs={PRODUCT_VIEWS.map((v) => ({ href: productsHref(query, { view: v.id }), label: v.label, count: counts[v.id], active: (query.view ?? "all") === v.id }))}
      />
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox label="Search products" placeholder="Name, SKU, barcode, collection or tag" value={query.q ?? ""} onSearch={(q) => go({ q })} />
        {collections.length ? (
          <Select
            label="Collection"
            hideLabel
            className="w-48"
            value={query.collection ?? ""}
            onValueChange={(v) => go({ collection: v || undefined })}
            options={[{ value: "", label: "All collections" }, ...collections.map((c) => ({ value: c, label: c }))]}
          />
        ) : null}
        <Select<ProductSort>
          label="Sort"
          hideLabel
          className="w-52"
          value={query.sort ?? "newest"}
          onValueChange={(v) => go({ sort: v })}
          options={PRODUCT_SORTS.map((s) => ({ value: s.id, label: s.label }))}
        />
        {hasProductFilters(query) ? (
          <Link
            href={productsHref({ view: query.view, sort: query.sort })}
            scroll={false}
            className="inline-flex h-11 items-center px-2 text-sm font-medium text-mute underline-offset-4 hover:text-ink hover:underline"
          >
            Clear filters
          </Link>
        ) : null}
      </div>
    </div>
  );
}
