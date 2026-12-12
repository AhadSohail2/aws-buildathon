import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StoreBlocks } from "@/components/storefront/sections";
import { HomeSkeleton } from "@/components/storefront/skeletons";
import { getStoreDesign, getStoreMenu, getStorePage, getStoreProducts, loadStore } from "@/lib/storefront/data";

export async function generateMetadata({ params }: PageProps<"/sites/[host]">): Promise<Metadata> {
  const { tenant } = await loadStore((await params).host);
  const page = await getStorePage(tenant.id, "home");
  const hero = page?.blocks.find((b) => b.type === "hero");
  const description = hero?.type === "hero" ? hero.subheading || hero.headline : undefined;
  const image = hero?.type === "hero" && hero.image ? `/media/${hero.image.key}-1200.webp` : undefined;
  return {
    title: { absolute: tenant.name },
    description,
    openGraph: { title: tenant.name, description, siteName: tenant.name, type: "website", images: image ? [image] : undefined },
  };
}

export default function StoreHome({ params }: PageProps<"/sites/[host]">) {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <Home params={params} />
    </Suspense>
  );
}

/** The home page's own sections; the layout draws its header and footer. */
async function Home({ params }: { params: Promise<{ host: string }> }) {
  const { tenant } = await loadStore((await params).host);
  const [page, products, menu, design] = await Promise.all([
    getStorePage(tenant.id, "home"),
    getStoreProducts(tenant.id),
    getStoreMenu(tenant.id),
    getStoreDesign(tenant.id),
  ]);
  if (!page) notFound();

  return (
    <StoreBlocks
      blocks={page.blocks.filter((b) => b.type !== "announcement" && b.type !== "header" && b.type !== "footer")}
      products={products}
      look={{ theme: tenant.theme, design }}
      brand={tenant.brand}
      menu={menu}
      locale={tenant.settings.language}
      whatsapp={tenant.settings.whatsapp}
      delivery={tenant.delivery}
    />
  );
}
