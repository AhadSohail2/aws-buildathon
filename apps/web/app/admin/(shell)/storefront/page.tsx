import { ButtonLink, Card, CardDescription, CardTitle, PageHeader, Pill, cx } from "@crackastore/ui";
import { ChevronRight, ExternalLink, Grid3x3, PackageOpen, Paintbrush, Plus, Settings2, Smartphone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getAdminContext, storeUrl } from "@/lib/data/tenant";
import { formatShortDate } from "@/lib/format";
import { readEditorLook } from "@/lib/storefront/editor-data";
import { TEMPLATE_SLUGS } from "@/lib/storefront/schema";
import { CopyStoreLink } from "./copy-store-link";
import { HomePreview, HomePreviewEmpty } from "./home-preview";

export const metadata: Metadata = { title: "Storefront" };

/** Every page of the store, each opening in the section editor. */
export default async function StorefrontPagesPage() {
  const { tenant, repo } = await getAdminContext();
  const [pages, homePage, products, look] = await Promise.all([
    repo.listStorePages(),
    repo.getStorePage("home"),
    repo.listProducts(),
    readEditorLook(tenant.id, tenant.theme),
  ]);
  const home = pages.find((p) => p.kind === "home");
  const product = pages.find((p) => p.slug === TEMPLATE_SLUGS.product);
  const collection = pages.find((p) => p.slug === TEMPLATE_SLUGS.collection);
  const content = pages.filter((p) => p.kind === "content");
  const url = storeUrl(tenant);
  const lookDirty = JSON.stringify(look.draft) !== JSON.stringify(look.published);
  const homeDraft = Boolean(home?.unpublished) || lookDirty;
  const activeProducts = products.filter((p) => p.status === "active");

  const templates: Array<{ slug: string; title: string; description: string; icon: ReactNode; edited?: string; unpublished?: boolean }> = [
    {
      slug: TEMPLATE_SLUGS.product,
      title: "Product page",
      icon: <PackageOpen aria-hidden />,
      description: "Photos, price, COD badges and related products.",
      edited: product?.savedAt,
      unpublished: product?.unpublished,
    },
    {
      slug: TEMPLATE_SLUGS.collection,
      title: "Collection page",
      icon: <Grid3x3 aria-hidden />,
      description: "Grid, sort and tabs for every collection.",
      edited: collection?.savedAt,
      unpublished: collection?.unpublished,
    },
  ];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow={`Storefront · ${tenant.host}`}
        title="Your store’s pages"
        actions={
          <>
            <ButtonLink href={url} target="_blank" variant="secondary" icon={<ExternalLink aria-hidden />}>
              View store
            </ButtonLink>
            <ButtonLink href="/admin/storefront/pages/new" icon={<Plus aria-hidden />}>
              Add page
            </ButtonLink>
          </>
        }
      />

      <Card className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-stretch">
        {homePage ? (
          <HomePreview
            blocks={homePage.blocks}
            products={products}
            look={look.draft}
            brand={tenant.brand}
            locale={tenant.settings.language}
            whatsapp={tenant.settings.whatsapp}
            delivery={tenant.delivery}
          />
        ) : (
          <HomePreviewEmpty />
        )}
        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <CardTitle>Home page</CardTitle>
            <CardDescription className="mt-1">
              Your header, footer and the sections customers see first.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {homeDraft ? <Pill tone="gold">Draft changes</Pill> : <Pill tone="green">Live</Pill>}
          </div>
          <div className="flex flex-col gap-1 text-xs text-mute">
            <p>
              {home?.publishedAt
                ? `Last published ${formatShortDate(home.publishedAt)}`
                : homePage
                  ? "Not published yet"
                  : "Using the starter layout"}
            </p>
            {home?.savedAt ? <p>Edited {formatShortDate(home.savedAt)}</p> : null}
            {homePage && activeProducts.length === 0 ? (
              <p>Add products and they will show in Featured products.</p>
            ) : null}
            {!homePage ? <p>Open Customize to start from the starter home for {tenant.brand}.</p> : null}
          </div>
          <div className="mt-auto flex flex-wrap items-center gap-2">
            <ButtonLink href="/admin/storefront/home" icon={<Paintbrush aria-hidden />}>
              Customize
            </ButtonLink>
            <ButtonLink
              href="/admin/storefront/home?device=mobile"
              variant="secondary"
              size="sm"
              icon={<Smartphone aria-hidden />}
            >
              Preview on phone
            </ButtonLink>
            <CopyStoreLink url={url} />
            <ButtonLink href={url} target="_blank" variant="secondary" size="sm" icon={<ExternalLink aria-hidden />}>
              View store
            </ButtonLink>
          </div>
        </div>
      </Card>

      <div className="flex flex-col gap-5">
        <div>
          <h2 className="font-display text-title font-semibold tracking-display">Templates</h2>
          <p className="mt-1 text-sm text-mute">Shared layouts for every product and collection.</p>
        </div>

        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {templates.map((t) => (
            <li key={t.slug}>
              <Link
                href={`/admin/storefront/${t.slug}`}
                className={cx(
                  "group flex h-full items-center gap-4 rounded-card border border-line bg-card px-5 py-4 shadow-card transition",
                  "hover:border-ink hover:bg-paper/70",
                )}
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-input bg-paper text-ink [&_svg]:size-5">
                  {t.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{t.title}</span>
                    {t.unpublished ? <Pill tone="gold">Unpublished changes</Pill> : null}
                  </span>
                  <span className="mt-0.5 block text-sm text-mute">{t.description}</span>
                  <span className="mt-1 block text-xs text-mute">
                    {t.edited ? `Edited ${formatShortDate(t.edited)}` : "Using the default layout"}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-sm font-medium text-mute transition group-hover:text-ink">
                  Customize
                  <ChevronRight aria-hidden className="size-4 transition group-hover:translate-x-0.5" />
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <Card padding="md" className="max-w-3xl">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <CardTitle as="h2" className="text-lg">
                Pages
              </CardTitle>
              <CardDescription>About, size guide and other pages customers open from the menu.</CardDescription>
            </div>
            <ButtonLink href="/admin/storefront/pages/new" variant="secondary" size="sm" icon={<Plus aria-hidden />}>
              Add page
            </ButtonLink>
          </div>
          {content.length === 0 ? (
            <p className="mt-4 border-t border-line pt-4 text-sm text-mute">
              No extra pages yet. Your home page is where customers decide to order.
            </p>
          ) : (
            <ul className="mt-4 flex flex-col border-t border-line">
              {content.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 border-b border-line py-3 last:border-b-0">
                  <Link href={`/admin/storefront/pages/${p.id}`} className="min-w-0 flex-1 hover:underline">
                    <span className="block font-semibold">{p.title}</span>
                    <span className="block font-mono text-xs text-mute">/pages/{p.slug}</span>
                  </Link>
                  {p.unpublished ? <Pill tone="gold">Unpublished changes</Pill> : null}
                  {p.menu !== "none" ? <Pill tone="blue">In {p.menu}</Pill> : null}
                  {p.visible ? <Pill tone="green">Visible</Pill> : <Pill>Hidden</Pill>}
                  <ButtonLink
                    href={`/admin/storefront/pages/${p.id}`}
                    variant="secondary"
                    size="sm"
                    icon={<Settings2 aria-hidden />}
                    aria-label={`Settings for ${p.title}`}
                  >
                    Settings
                  </ButtonLink>
                  <ButtonLink href={`/admin/storefront/${p.slug}`} size="sm" icon={<Paintbrush aria-hidden />} aria-label={`Customize ${p.title}`}>
                    Customize
                  </ButtonLink>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
