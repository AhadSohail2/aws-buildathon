import { withTenant } from "@crackastore/db";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { storeFontVariables } from "@/app/fonts-store";
import { CITIES } from "@/lib/data/cities";
import { adminRepository, storeUrl } from "@/lib/data/tenant";
import { collectionSlug, collectionsOf, collectionTabs } from "@/lib/storefront/catalog";
import { readEditorLook } from "@/lib/storefront/editor-data";
import { PAGE_KIND_LABELS, TEMPLATE_SLUGS, pageKindOf } from "@/lib/storefront/schema";
import { defaultTemplate } from "@/lib/storefront/templates";
import { forPage, readBlocks } from "@/lib/storefront/validate";
import { parsePreviewDevice } from "./device-frame";
import { StorefrontEditor } from "./editor";

export const metadata: Metadata = { title: "Storefront editor" };

export default function EditorPage({ params, searchParams }: PageProps<"/admin/storefront/[page]">) {
  return (
    <Suspense fallback={<div className="flex min-h-dvh items-center justify-center bg-paper text-sm text-mute" aria-busy>Opening the editor…</div>}>
      <EditorLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditorLoader({
  params,
  searchParams,
}: {
  params: Promise<{ page: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ page: slug }, sp] = await Promise.all([params, searchParams]);
  const initialDevice = parsePreviewDevice(sp.device);
  const repo = await adminRepository();
  const { tenant } = repo;
  const [rows, pages, products, look] = await Promise.all([
    withTenant(tenant.id, (tx) => tx.storePage.findMany({ where: { slug: { in: [slug, "home"] } } })),
    repo.listStorePages(),
    repo.listProducts(),
    readEditorLook(tenant.id, tenant.theme),
  ]);
  const row = rows.find((r) => r.slug === slug);
  const kind = pageKindOf(slug, row?.kind);
  // Templates exist before their first save; anything else must be a real page.
  if (!row && kind !== "product" && kind !== "collection") notFound();

  const stored = row ? readBlocks(row.blocks) : defaultTemplate(kind as "product" | "collection");
  const blocks = forPage(kind, stored);
  const published = row?.publishedBlocks ? forPage(kind, readBlocks(row.publishedBlocks)) : row ? [] : blocks;
  const unpublished =
    JSON.stringify(blocks) !== JSON.stringify(published) || JSON.stringify(look.draft) !== JSON.stringify(look.published);

  // Home's header and footer frame every other page.
  const home = rows.find((r) => r.slug === "home");
  const homeBlocks = home ? forPage("home", readBlocks(home.publishedBlocks ?? home.blocks)) : [];
  const chrome = {
    top: homeBlocks.filter((b) => b.type === "announcement" || b.type === "header"),
    footer: homeBlocks.filter((b) => b.type === "footer"),
  };

  const content = pages.filter((p) => p.kind === "content");
  const visibleContent = content.filter((p) => p.visible);
  const active = products.filter((p) => p.status === "active");
  const collections = collectionsOf(active);
  const suggestions = [
    { value: "/", label: "Home" },
    { value: "/collections/all", label: "All products" },
    { value: "/collections/sale", label: "Sale" },
    ...collections.map((c) => ({ value: `/collections/${collectionSlug(c)}`, label: `Collection: ${c}` })),
    ...visibleContent.map((p) => ({ value: `/pages/${p.slug}`, label: `Page: ${p.title}` })),
    { value: "/search", label: "Search" },
    { value: "/cart", label: "Bag" },
  ];
  // A collection called "Sale" or "All" points at the same URL as the built-ins.
  const links = suggestions.filter((l, i) => suggestions.findIndex((x) => x.value === l.value) === i);
  const menu = {
    header: visibleContent.filter((p) => p.menu === "header").map((p) => ({ label: p.title, href: `/pages/${p.slug}` })),
    footer: visibleContent.filter((p) => p.menu === "footer").map((p) => ({ label: p.title, href: `/pages/${p.slug}` })),
  };
  const switcher = [
    { slug: "home", title: PAGE_KIND_LABELS.home, group: "Store" },
    { slug: TEMPLATE_SLUGS.product, title: PAGE_KIND_LABELS.product, group: "Store" },
    { slug: TEMPLATE_SLUGS.collection, title: PAGE_KIND_LABELS.collection, group: "Store" },
    ...content.map((p) => ({ slug: p.slug, title: p.title, group: "Pages" })),
  ];

  // Template previews show a real product (the bestseller) and the whole catalog.
  const sample = [...active].sort((a, b) => b.sold30d - a.sold30d)[0];
  const pageData =
    kind === "product"
      ? { host: tenant.host, product: sample, cities: [...CITIES] }
      : kind === "collection"
        ? { collection: { slug: "all", title: "All products", products: active, tabs: collectionTabs(active, tenant.settings.language) } }
        : {};
  const title = row && kind !== "product" && kind !== "collection" ? row.title : PAGE_KIND_LABELS[kind];

  return (
    <StorefrontEditor
      page={{ slug, title, blocks, savedAt: (row?.savedAt ?? new Date()).toISOString() }}
      kind={kind}
      pages={switcher}
      chrome={chrome}
      pageData={pageData}
      look={look.draft}
      unpublished={unpublished}
      products={products}
      collections={collections}
      links={links}
      menu={menu}
      tenant={{
        host: tenant.host,
        brand: tenant.brand,
        url: storeUrl(tenant) + (kind === "content" ? `/pages/${slug}` : kind === "collection" ? "/collections/all" : kind === "product" && sample ? `/products/${sample.slug}` : ""),
        whatsapp: tenant.settings.whatsapp,
        locale: tenant.settings.language,
        fontClass: storeFontVariables,
        delivery: tenant.delivery,
      }}
      initialDevice={initialDevice}
    />
  );
}
