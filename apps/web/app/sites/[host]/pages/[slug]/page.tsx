import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Container, StoreBlocks } from "@/components/storefront/sections";
import { PageSkeleton } from "@/components/storefront/skeletons";
import { plainText } from "@/lib/storefront/richtext";
import { getStoreContentPage, getStoreDesign, getStoreMenu, getStoreProducts, loadStore } from "@/lib/storefront/data";

/** Pages render on first visit and stay cached until edited; one sample param satisfies build validation. */
export function generateStaticParams() {
  return [{ slug: "about" }];
}

export async function generateMetadata({ params }: PageProps<"/sites/[host]/pages/[slug]">): Promise<Metadata> {
  const { host, slug } = await params;
  const { tenant } = await loadStore(host);
  const page = await getStoreContentPage(tenant.id, slug);
  if (!page) return { title: { absolute: tenant.name } };
  const body = page.blocks.find((b) => b.type === "richtext");
  return {
    title: { absolute: `${page.title} · ${tenant.name}` },
    description: page.seoDescription || (body?.type === "richtext" ? plainText(body.body) : undefined),
  };
}

export default function ContentPage({ params }: PageProps<"/sites/[host]/pages/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ host: string; slug: string }> }) {
  const { host, slug } = await params;
  const { tenant } = await loadStore(host);
  const [page, products, design, menu] = await Promise.all([
    getStoreContentPage(tenant.id, slug),
    getStoreProducts(tenant.id),
    getStoreDesign(tenant.id),
    getStoreMenu(tenant.id),
  ]);
  if (!page) notFound();
  // Pages that open with a hero or banner have their own big heading.
  const opener = page.blocks.find((b) => b.visible);
  const showTitle = !opener || (opener.type !== "hero" && opener.type !== "banner");

  return (
    <article>
      {showTitle ? (
        <div className="pt-10 lg:pt-16">
          <Container className="max-w-3xl">
            <h1 dir="auto" className="font-display text-heading font-semibold tracking-display-lg md:text-hero">{page.title}</h1>
          </Container>
        </div>
      ) : (
        <h1 className="sr-only">{page.title}</h1>
      )}
      <StoreBlocks
        blocks={page.blocks}
        products={products}
        look={{ theme: tenant.theme, design }}
        brand={tenant.brand}
        menu={menu}
        locale={tenant.settings.language}
        whatsapp={tenant.settings.whatsapp}
        delivery={tenant.delivery}
      />
    </article>
  );
}
