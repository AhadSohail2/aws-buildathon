import { StoreBlocks } from "@/components/storefront/sections";
import type { Product } from "@/lib/data/types";
import type { Locale } from "@/lib/i18n/messages";
import type { Block } from "@/lib/storefront/blocks";
import { storeLookAttrs, storeLookStyle, type StoreLook } from "@/lib/storefront/design";
import { forPage, readBlocks } from "@/lib/storefront/validate";

/**
 * Live miniature of the draft homepage for the storefront overview.
 * Keeps one full product row (no lone leftover card).
 */
export function HomePreview({
  blocks,
  products,
  look,
  brand,
  locale,
  whatsapp,
  delivery,
}: {
  blocks: Block[] | unknown;
  products: Product[];
  look: StoreLook;
  brand: string;
  locale: Locale;
  whatsapp: string | null;
  delivery: { fee: number; freeOver: number };
}) {
  const page = forPage("home", readBlocks(blocks)).map((b) =>
    b.type === "featured" ? { ...b, limit: Math.min(b.limit, 3), columns: "3" as const } : b,
  );
  return (
    <div
      aria-hidden
      inert
      className="pointer-events-none aspect-[16/10] overflow-hidden rounded-row border border-line bg-store-bg"
    >
      <div
        lang={locale}
        dir={locale === "ur" ? "rtl" : "ltr"}
        {...storeLookAttrs(look.design)}
        style={{ ...storeLookStyle(look), width: 960, zoom: 0.34 }}
        className="origin-top-left font-sans text-ink"
      >
        <StoreBlocks
          blocks={page}
          products={products}
          look={look}
          brand={brand}
          locale={locale}
          whatsapp={whatsapp}
          delivery={delivery}
        />
      </div>
    </div>
  );
}

/** Quiet stand-in when the home page row does not exist yet. */
export function HomePreviewEmpty() {
  return (
    <div className="flex aspect-[16/10] items-center justify-center rounded-row border border-dashed border-line bg-paper px-6 text-center text-sm text-mute">
      Your starter home page will appear here once you open the editor.
    </div>
  );
}
