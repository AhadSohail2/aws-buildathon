import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StoreBlocks } from "@/components/storefront/sections";
import { GridSkeleton } from "@/components/storefront/skeletons";
import { t, type Locale } from "@/lib/i18n/messages";
import { collectionTabs, resolveCollection } from "@/lib/storefront/catalog";
import { getStoreDesign, getStoreMenu, getStoreProducts, getStoreTemplate, loadStore } from "@/lib/storefront/data";

/** Collections render on first visit and stay cached with the catalog. */
export function generateStaticParams() {
  return [{ slug: "all" }];
}

function titleFor(slug: string, found: { title: string }, locale: Locale) {
  return slug === "all" ? t(locale, "allProducts") : slug === "sale" ? t(locale, "sale") : found.title;
}

export async function generateMetadata({ params }: PageProps<"/sites/[host]/collections/[slug]">): Promise<Metadata> {
  const { host, slug } = await params;
  const { tenant } = await loadStore(host);
  const found = resolveCollection(await getStoreProducts(tenant.id), slug);
  return { title: { absolute: `${found ? titleFor(slug, found, tenant.settings.language) : tenant.name} · ${tenant.name}` } };
}

export default function CollectionPage({ params }: PageProps<"/sites/[host]/collections/[slug]">) {
  return (
    <Suspense fallback={<GridSkeleton />}>
      <Collection params={params} />
    </Suspense>
  );
}

/** The collection page template (merchant-editable sections) around this collection. */
async function Collection({ params }: { params: Promise<{ host: string; slug: string }> }) {
  const { host, slug } = await params;
  const { tenant } = await loadStore(host);
  const [products, design, blocks, menu] = await Promise.all([
    getStoreProducts(tenant.id),
    getStoreDesign(tenant.id),
    getStoreTemplate(tenant.id, "collection"),
    getStoreMenu(tenant.id),
  ]);
  const found = resolveCollection(products, slug);
  if (!found) notFound();
  const locale = tenant.settings.language;

  return (
    <StoreBlocks
      blocks={blocks}
      products={products}
      look={{ theme: tenant.theme, design }}
      brand={tenant.brand}
      menu={menu}
      locale={locale}
      whatsapp={tenant.settings.whatsapp}
      delivery={tenant.delivery}
      page={{ host, collection: { slug, title: titleFor(slug, found, locale), products: found.products, tabs: collectionTabs(products, locale) } }}
    />
  );
}
