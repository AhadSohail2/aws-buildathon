import { Money, cx } from "@crackastore/ui";
import Link from "next/link";
import type { Product } from "@/lib/data/types";
import { isOnSale } from "@/lib/storefront/catalog";
import type { StoreDesign } from "@/lib/storefront/design";
import { t, type Locale } from "@/lib/i18n/messages";
import { ProductMedia } from "../product-media";

/** Stock at or below this shows “Only n left” when the section asks for it. */
export const LOW_STOCK = 5;

const cardAspect: Record<StoreDesign["cardAspect"], string> = {
  square: "aspect-square",
  portrait: "aspect-[4/5]",
  landscape: "aspect-[4/3]",
};

export function ProductCard({
  product,
  design,
  locale,
  sizes = "(min-width: 1024px) 25vw, 50vw",
  headingLevel = "h3",
  showStock = false,
  showCod = false,
}: {
  product: Product;
  design: StoreDesign;
  locale: Locale;
  sizes?: string;
  headingLevel?: "h2" | "h3";
  /** Show “Only n left” when stock is 1–5. */
  showStock?: boolean;
  /** Show a COD badge on the card. */
  showCod?: boolean;
}) {
  const sale = isOnSale(product);
  const off = sale ? Math.round((1 - product.price / product.compareAtPrice!) * 100) : 0;
  const soldOut = product.stock <= 0;
  const lowStock = showStock && !soldOut && product.stock > 0 && product.stock <= LOW_STOCK;
  const Heading = headingLevel;
  const second = product.images[1];
  return (
    <Link href={`/products/${product.slug}`} className="group block">
      <div className={cx("relative overflow-hidden rounded-input bg-sand/40", cardAspect[design.cardAspect])}>
        <ProductMedia
          image={product.images[0]}
          art={product.art}
          alt={product.name}
          sizes={sizes}
          className="absolute inset-0 size-full transition duration-500 motion-safe:group-hover:scale-[1.03]"
        />
        {second ? (
          <ProductMedia
            image={second}
            art={product.art}
            alt=""
            sizes={sizes}
            className="absolute inset-0 size-full opacity-0 transition duration-500 group-hover:opacity-100"
          />
        ) : null}
        <div className="absolute start-2 top-2 flex flex-col items-start gap-1">
          {soldOut ? (
            <span className="rounded-badge bg-ink px-2 py-0.5 text-2xs font-semibold text-paper">{t(locale, "soldOut")}</span>
          ) : (
            <>
              {sale && design.saleBadge ? (
                <span className="rounded-badge bg-store-primary px-2 py-0.5 text-2xs font-semibold text-store-on-primary">−{off}%</span>
              ) : null}
              {showCod ? (
                <span className="rounded-badge bg-green-soft px-2 py-0.5 text-2xs font-semibold text-green">{t(locale, "codBadge")}</span>
              ) : null}
            </>
          )}
        </div>
      </div>
      <Heading dir="auto" className="mt-2.5 line-clamp-2 text-sm font-semibold @3xl:text-md group-hover:underline group-hover:underline-offset-2">
        {product.name}
      </Heading>
      <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-sm">
        <Money amount={product.price} />
        {sale ? (
          <s className="text-xs opacity-60">
            <Money amount={product.compareAtPrice!} />
          </s>
        ) : null}
      </p>
      {lowStock ? <p className="mt-1 text-2xs font-medium text-gold">{t(locale, "onlyLeft", { n: product.stock })}</p> : null}
    </Link>
  );
}
