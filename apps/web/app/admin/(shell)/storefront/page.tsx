import { ButtonLink, Card, CardDescription, CardTitle, PageHeader, Pill } from "@crackastore/ui";
import { ExternalLink, Grid3x3, House, PackageOpen, Paintbrush, Plus, Settings2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getAdminContext, storeUrl } from "@/lib/data/tenant";
import { formatShortDate } from "@/lib/format";
import { TEMPLATE_SLUGS } from "@/lib/storefront/schema";

export const metadata: Metadata = { title: "Storefront" };

/** Every page of the store, each opening in the section editor. */
export default async function StorefrontPagesPage() {
  const { tenant, repo } = await getAdminContext();
  const pages = await repo.listStorePages();
  const home = pages.find((p) => p.kind === "home");
  const product = pages.find((p) => p.slug === TEMPLATE_SLUGS.product);
  const collection = pages.find((p) => p.slug === TEMPLATE_SLUGS.collection);
  const content = pages.filter((p) => p.kind === "content");

  const templates: Array<{ slug: string; title: string; description: string; icon: ReactNode; edited?: string; unpublished?: boolean }> = [
    {
      slug: "home", title: "Home page", icon: <House aria-hidden />,
      description: "Your header, footer and the sections customers see first.",
      edited: home?.savedAt, unpublished: home?.unpublished,
    },
    {
      slug: TEMPLATE_SLUGS.product, title: "Product page", icon: <PackageOpen aria-hidden />,
      description: "Every product: photo side, buttons and badges, plus sections like reviews, FAQs and related products.",
      edited: product?.savedAt, unpublished: product?.unpublished,
    },
    {
      slug: TEMPLATE_SLUGS.collection, title: "Collection page", icon: <Grid3x3 aria-hidden />,
      description: "Every collection, Sale and All products: grid columns, filters and sections above or below.",
      edited: collection?.savedAt, unpublished: collection?.unpublished,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={`Storefront · ${tenant.host}`}
        title="Your store’s pages"
        actions={
          <>
            <ButtonLink href={storeUrl(tenant)} target="_blank" variant="secondary" icon={<ExternalLink aria-hidden />}>
              View store
            </ButtonLink>
            <ButtonLink href="/admin/storefront/pages/new" icon={<Plus aria-hidden />}>
              Add page
            </ButtonLink>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        {templates.map((t) => (
          <Card key={t.slug} className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-input bg-paper [&_svg]:size-5">{t.icon}</span>
              <div className="min-w-0">
                <CardTitle>{t.title}</CardTitle>
                <CardDescription>{t.description}</CardDescription>
              </div>
            </div>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-mute">
                {t.edited ? `Edited ${formatShortDate(t.edited)}` : "Using the default layout"}
                {t.unpublished ? <Pill tone="gold" className="ms-2">Unpublished changes</Pill> : null}
              </span>
              <ButtonLink href={`/admin/storefront/${t.slug}`} icon={<Paintbrush aria-hidden />} aria-label={`Customize ${t.title}`}>
                Customize
              </ButtonLink>
            </div>
          </Card>
        ))}
      </div>

      <Card>
        <CardTitle>Pages</CardTitle>
        <CardDescription>About, returns, size guide: anything customers ask about. Customize any page with sections.</CardDescription>
        {content.length === 0 ? (
          <p className="mt-6 rounded-row bg-paper px-4 py-6 text-center text-sm text-mute">
            No pages yet. Start with a returns policy, it’s the question COD customers ask most.
          </p>
        ) : (
          <ul className="mt-4 flex flex-col">
            {content.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 border-b border-line py-3 last:border-b-0">
                <Link href={`/admin/storefront/pages/${p.id}`} className="min-w-0 flex-1 hover:underline">
                  <span className="block font-semibold">{p.title}</span>
                  <span className="block font-mono text-xs text-mute">/pages/{p.slug}</span>
                </Link>
                {p.unpublished ? <Pill tone="gold">Unpublished changes</Pill> : null}
                {p.menu !== "none" ? <Pill tone="blue">In {p.menu}</Pill> : null}
                {p.visible ? <Pill tone="green">Visible</Pill> : <Pill>Hidden</Pill>}
                <ButtonLink href={`/admin/storefront/pages/${p.id}`} variant="secondary" size="sm" icon={<Settings2 aria-hidden />} aria-label={`Settings for ${p.title}`}>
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
  );
}
