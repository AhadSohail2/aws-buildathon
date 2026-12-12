import { cx } from "@crackastore/ui";
import type { Metadata } from "next";
import { notoNastaliq } from "@/app/fonts-urdu";
import { storeFontVariables } from "@/app/fonts-store";
import { StoreBlocks } from "@/components/storefront/sections";
import { WhatsAppButton } from "@/components/storefront/whatsapp-button";
import { platformHost } from "@/lib/config";
import { dirOf } from "@/lib/i18n/messages";
import { storeLookAttrs, storeLookStyle } from "@/lib/storefront/design";
import { getStore, getStoreChrome, knownStoreHosts } from "@/lib/storefront/data";

/** Prerender the live stores; others render on first request. */
export async function generateStaticParams() {
  const hosts = await knownStoreHosts();
  // Cache Components needs at least one param to validate the route at build time.
  return (hosts.length ? hosts : [platformHost("example")]).map((host) => ({ host }));
}

/** The merchant's browser icon, when they uploaded one; otherwise the platform's. */
export async function generateMetadata({ params }: LayoutProps<"/sites/[host]">): Promise<Metadata> {
  const tenant = await getStore((await params).host);
  if (!tenant) return {};
  const { design } = await getStoreChrome(tenant.id);
  if (!design.favicon) return {};
  const url = `/media/${design.favicon.key}-400.webp`;
  return { icons: { icon: [{ url, type: "image/webp" }], apple: url } };
}

/**
 * The store's frame depends on which store the host is (cached per host), so
 * arriving at a store may block on it; navigating inside the store keeps the
 * header and footer on screen while each page streams in behind Suspense.
 */
export const instant = false;

/**
 * Every store page: language and direction, the look (colours, fonts,
 * corners) and the published announcement bar, header and footer. Urdu
 * stores render right to left and load Noto Nastaliq; English stores never
 * download it.
 */
export default async function StoreLayout({ children, params }: LayoutProps<"/sites/[host]">) {
  const tenant = await getStore((await params).host);
  if (!tenant) return <div className="flex min-h-dvh flex-col">{children}</div>;
  const locale = tenant.settings.language;
  const chrome = await getStoreChrome(tenant.id);
  const look = { theme: tenant.theme, design: chrome.design };
  const common = { products: [], look, brand: tenant.brand, menu: chrome.menu, locale, whatsapp: tenant.settings.whatsapp };
  return (
    <div
      lang={locale}
      dir={dirOf(locale)}
      {...storeLookAttrs(look.design)}
      style={storeLookStyle(look)}
      className={cx(storeFontVariables, locale === "ur" && notoNastaliq.variable, "flex min-h-dvh flex-col bg-store-bg font-sans text-ink")}
    >
      <a href="#main" className="sr-only z-50 rounded-input bg-ink px-4 py-2 text-paper focus:not-sr-only focus:fixed focus:start-3 focus:top-3">
        Skip to content
      </a>
      <StoreBlocks blocks={chrome.top} {...common} />
      <main id="main" className="@container flex flex-1 flex-col">
        {children}
      </main>
      <StoreBlocks blocks={chrome.footer} {...common} />
      <WhatsAppButton
        design={look.design}
        storeWhatsapp={tenant.settings.whatsapp}
        brand={tenant.brand}
        locale={locale}
      />
    </div>
  );
}
