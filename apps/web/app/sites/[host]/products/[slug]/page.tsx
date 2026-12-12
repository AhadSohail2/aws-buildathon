import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StoreBlocks } from "@/components/storefront/sections";
import { ProductSkeleton } from "@/components/storefront/skeletons";
import { CITIES } from "@/lib/data/cities";
import type { Product } from "@/lib/data/types";
import { getStore, getStoreDesign, getStoreMenu, getStoreProduct, getStoreProducts, getStoreTemplate, loadStore } from "@/lib/storefront/data";

/**
 * Prerender each store's newest products at build time; the rest render on
 * first visit and are cached by tag like the others.
 */
export async function generateStaticParams({ params }: { params: { host: string } }) {
  // Best effort: without a reachable database, prerender one placeholder and render the rest on request.
  const products = await getStore(params.host)
    .then((tenant) => (tenant ? getStoreProducts(tenant.id) : []))
    .then((all) => all.slice(0, 20))
    .catch(() => []);
  return (products.length ? products : [{ slug: "example" }]).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/sites/[host]/products/[slug]">): Promise<Metadata> {
  const { host, slug } = await params;
  const { tenant } = await loadStore(host);
  const product = await getStoreProduct(tenant.id, slug);
  if (!product) return { title: { absolute: tenant.name } };
  const description = product.seoDescription || product.description.replace(/\s+/g, " ").slice(0, 160) || undefined;
  const image = product.images[0] ? `/media/${product.images[0].key}-1200.webp` : undefined;
  return {
    title: { absolute: `${product.seoTitle || product.name} · ${tenant.name}` },
    description,
    openGraph: { title: product.seoTitle || product.name, description, siteName: tenant.name, images: image ? [image] : undefined },
  };
}

/** JSON-LD for search engines; "<" is escaped so merchant text can't close the script tag. */
function productJsonLd(product: Product, storeName: string, currency: string) {
  const data = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    description: product.description || undefined,
    image: product.images.map((i) => `/media/${i.key}-1200.webp`),
    brand: { "@type": "Brand", name: storeName },
    offers: {
      "@type": "Offer",
      price: (product.price / 100).toFixed(2),
      priceCurrency: currency,
      availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };
  return JSON.stringify(data).replace(/</g, "\u003c");
}

export default function ProductPage({ params }: PageProps<"/sites/[host]/products/[slug]">) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductContent params={params} />
    </Suspense>
  );
}

/** The product page template (merchant-editable sections) around this product. */
async function ProductContent({ params }: { params: Promise<{ host: string; slug: string }> }) {
  const { host, slug } = await params;
  const { tenant } = await loadStore(host);
  const [product, products, design, blocks, menu] = await Promise.all([
    getStoreProduct(tenant.id, slug),
    getStoreProducts(tenant.id),
    getStoreDesign(tenant.id),
    getStoreTemplate(tenant.id, "product"),
    getStoreMenu(tenant.id),
  ]);
  if (!product) notFound();

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: productJsonLd(product, tenant.name, tenant.settings.currency) }} />
      <StoreBlocks
        blocks={blocks}
        products={products}
        look={{ theme: tenant.theme, design }}
        brand={tenant.brand}
        menu={menu}
        locale={tenant.settings.language}
        whatsapp={tenant.settings.whatsapp}
        delivery={tenant.delivery}
        page={{ host, product, cities: [...CITIES] }}
      />
    </>
  );
}
