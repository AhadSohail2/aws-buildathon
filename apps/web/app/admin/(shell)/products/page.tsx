import { ButtonLink, Card, EmptyState, PageHeader, Pagination } from "@crackastore/ui";
import { Plus, Upload } from "lucide-react";
import type { Metadata } from "next";
import { getAdminContext, storeUrl } from "@/lib/data/tenant";
import { PRODUCTS_PER_PAGE, PRODUCT_VIEWS, hasProductFilters, parseProductsQuery, productsHref } from "@/lib/catalog/query";
import { ProductsFilters } from "./products-filters";
import { ProductsTable, type ProductRow } from "./products-table";

export const metadata: Metadata = { title: "Products" };

export default async function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  const sp = await searchParams;
  const query = parseProductsQuery(sp);
  const { tenant, repo } = await getAdminContext();
  const page = query.page ?? 1;
  const { view, q, collection } = query;
  const rest = { q, collection };
  const [products, counts, collections] = await Promise.all([
    repo.listProductsPage(query, { take: PRODUCTS_PER_PAGE, skip: (page - 1) * PRODUCTS_PER_PAGE }),
    repo.countProductViews(rest),
    repo.listCollections(),
  ]);
  const total = counts[view ?? "all"];
  const pages = Math.max(1, Math.ceil(total / PRODUCTS_PER_PAGE));
  const viewLabel = PRODUCT_VIEWS.find((v) => v.id === (view ?? "all"))!.label;

  const rows: ProductRow[] = products.map((p) => ({
    id: p.id, name: p.name, sku: p.sku, status: p.status, variantCount: p.variantCount, stock: p.stock, lowStockAt: p.lowStockAt,
    price: p.price, compareAtPrice: p.compareAtPrice, sold30d: p.sold30d, collection: p.collection, tags: p.tags, art: p.art,
    image: p.images[0] ? `/media/${p.images[0].key}-400.webp` : undefined,
    storeUrl: storeUrl(tenant, `/products/${p.slug}`),
  }));
  const tags = [...new Set(products.flatMap((p) => p.tags))].sort();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={`Catalog · ${counts.all.toLocaleString("en-US")} products`}
        title="Products"
        actions={
          <>
            <ButtonLink href="/admin/products/import" variant="secondary" icon={<Upload aria-hidden />}>
              Import CSV
            </ButtonLink>
            <ButtonLink href="/admin/products/new" icon={<Plus aria-hidden />}>
              Add product
            </ButtonLink>
          </>
        }
      />
      {sp.created ? (
        <p role="status" className="rounded-row bg-green-soft px-4 py-3 text-sm text-green">
          Product saved.
        </p>
      ) : null}
      <ProductsFilters key={productsHref(query)} query={query} counts={counts} collections={collections} />
      {rows.length ? (
        <ProductsTable rows={rows} collections={collections} tags={tags} />
      ) : (
        <Card>
          {counts.all === 0 ? (
            <EmptyState
              title="Add your first product"
              action={
                <ButtonLink href="/admin/products/new" icon={<Plus aria-hidden />}>
                  Add product
                </ButtonLink>
              }
            >
              Or import a spreadsheet from Shopify, Daraz or Excel.
            </EmptyState>
          ) : (
            <EmptyState
              title="No products here"
              action={hasProductFilters(query) ? <ButtonLink href={productsHref({ view })} variant="secondary">Clear filters</ButtonLink> : undefined}
            >
              {hasProductFilters(query) ? "Nothing matches these filters." : `No products are “${viewLabel}”.`}
            </EmptyState>
          )}
        </Card>
      )}
      {total > 0 ? (
        <Pagination
          className="mt-2"
          page={page}
          perPage={PRODUCTS_PER_PAGE}
          total={total}
          prevHref={page > 1 ? productsHref(query, { page: page - 1 }) : undefined}
          nextHref={page < pages ? productsHref(query, { page: page + 1 }) : undefined}
        />
      ) : null}
    </div>
  );
}
