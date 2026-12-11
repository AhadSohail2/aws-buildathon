import type { Metadata } from "next";
import { Suspense } from "react";
import { Container } from "@/components/storefront/sections";
import { GridSkeleton } from "@/components/storefront/skeletons";
import { t } from "@/lib/i18n/messages";
import { getStoreDesign, getStoreProducts, loadStore } from "@/lib/storefront/data";
import { SearchView } from "./search-view";

export const metadata: Metadata = { title: "Search", robots: { index: false } };

export default function SearchPage({ params }: PageProps<"/sites/[host]/search">) {
  return (
    <Suspense fallback={<GridSkeleton />}>
      <SearchContent params={params} />
    </Suspense>
  );
}

async function SearchContent({ params }: { params: Promise<{ host: string }> }) {
  const { host } = await params;
  const { tenant } = await loadStore(host);
  const [products, design] = await Promise.all([getStoreProducts(tenant.id), getStoreDesign(tenant.id)]);
  const locale = tenant.settings.language;
  return (
      <Container className="py-8 lg:py-12">
        <h1 className="font-display text-heading font-semibold tracking-display-lg md:text-hero">{t(locale, "search")}</h1>
        {/* The query is read in the browser, so the page itself can be cached. */}
        <Suspense fallback={<div className="mt-5 h-13 max-w-2xl rounded-pill bg-card" />}>
          <SearchView products={products} design={design} locale={locale} />
        </Suspense>
      </Container>
  );
}
