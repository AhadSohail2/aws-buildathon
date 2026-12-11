"use client";

import { Money, Pill, QuantityStepper, SelectField, cx, formatMoney, isSafeColor } from "@crackastore/ui";
import { Banknote, ChevronDown, RefreshCw, Truck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addToCart } from "@/lib/storefront/actions";
import { ProductMedia } from "@/components/product-media";
import { StripeArt } from "@/components/stripe-art";
import type { Product } from "@/lib/data/types";
import type { ProductMainBlock } from "@/lib/storefront/blocks";
import { collectionSlug } from "@/lib/storefront/catalog";
import { deliveryDaysKey } from "@/lib/storefront/delivery";
import { translator, type Locale } from "@/lib/i18n/messages";
import { addToBagCount } from "./bag-count";
import { storeButtonClass } from "./store-button";

type Settings = Pick<ProductMainBlock, "galleryPosition" | "showBreadcrumbs" | "showBuyNow" | "showDelivery" | "showTrust" | "showDescription">;

/**
 * The product itself: gallery, price, options, add to cart. Rendered by the
 * "Product details" section of the product page template. Breakpoints are
 * container queries so the editor's phone preview shows the phone layout.
 */
export function ProductView({
  host,
  product,
  cities,
  locale,
  settings,
  preview,
}: {
  host: string;
  locale: Locale;
  product: Product;
  cities: string[];
  settings: Settings;
  /** Editor preview: the buy bar sticks inside the frame instead of the window. */
  preview?: boolean;
}) {
  const tr = translator(locale);
  const router = useRouter();
  const [color, setColor] = useState(product.colors[0]!);
  const [size, setSize] = useState<string | undefined>(product.sizes[0]);
  const [qty, setQty] = useState(1);
  const [city, setCity] = useState("Lahore");
  const [cityOpen, setCityOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const variant = [color.name, size].filter(Boolean).join(" · ");

  const add = (then: "/cart" | "/checkout") => {
    if (preview) return;
    startTransition(async () => {
      setError(null);
      const res = await addToCart(host, product.id, variant, qty);
      if (res.ok) {
        addToBagCount(qty);
        router.push(then);
      } else setError(res.error ?? "Could not add to your bag.");
    });
  };

  const off = product.compareAtPrice && product.compareAtPrice > product.price ? Math.round((1 - product.price / product.compareAtPrice) * 100) : 0;
  const low = product.stock > 0 && product.stock <= product.lowStockAt;
  const soldOut = product.stock <= 0;
  const slides = product.images.length
    ? product.images.map((img, i) => ({
        key: img.key, i,
        node: <ProductMedia image={img} art={product.art} alt={img.alt || product.name} sizes="(min-width: 1024px) 50vw, 100vw" className="size-full" />,
        thumb: <ProductMedia image={img} art={product.art} alt="" sizes="96px" className="size-full" />,
      }))
    : product.colors.map((c, i) => ({
        key: c.name, i,
        node: <StripeArt art={c.art} label={`${product.name} in ${c.name}`} className="size-full" />,
        thumb: <StripeArt art={c.art} className="size-full" />,
      }));

  const scrollTo = (i: number) => {
    setActive(i);
    document.getElementById(`slide-${product.id}-${i}`)?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  };
  const photosRight = settings.galleryPosition === "right";

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-6 pb-10 @3xl:px-8 @3xl:pt-8 @5xl:grid-cols-2 @5xl:gap-12 @5xl:pb-16">
      {/* Gallery */}
      <div className={cx("@5xl:sticky @5xl:top-24 @5xl:self-start", photosRight && "@5xl:order-2")}>
        <div
          className="flex snap-x snap-mandatory overflow-x-auto @3xl:rounded-card [scrollbar-width:none]"
          aria-label="Product images"
          onScroll={(e) => {
            const el = e.currentTarget;
            setActive(Math.round(Math.abs(el.scrollLeft) / el.clientWidth));
          }}
        >
          {slides.map((s) => (
            <div key={s.key} id={`slide-${product.id}-${s.i}`} className="aspect-square w-full shrink-0 snap-center overflow-hidden bg-sand/40">
              {s.node}
            </div>
          ))}
        </div>
        {slides.length > 1 ? (
          <>
            <div className="mt-3 flex justify-center gap-1.5 @3xl:hidden" aria-hidden>
              {slides.map((s) => (
                <span key={s.key} className={cx("h-1.5 rounded-full transition-all", s.i === active ? "w-5 bg-ink" : "w-1.5 bg-ink/25")} />
              ))}
            </div>
            <div className="mt-3 hidden gap-2 @3xl:flex">
              {slides.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => scrollTo(s.i)}
                  aria-label={`Show image ${s.i + 1}`}
                  aria-current={s.i === active}
                  className={cx("size-18 overflow-hidden rounded-input border-2", s.i === active ? "border-ink" : "border-transparent opacity-70 hover:opacity-100")}
                >
                  {s.thumb}
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>

      {/* Details */}
      <div className={cx("px-5 @3xl:px-0", photosRight && "@5xl:order-1")}>
        {settings.showBreadcrumbs && product.collection ? (
          <nav aria-label="Breadcrumb" className="text-xs opacity-70">
            <Link href="/" className="hover:underline">{tr("home")}</Link>
            <span aria-hidden> / </span>
            <Link href={`/collections/${collectionSlug(product.collection)}`} className="hover:underline">{product.collection}</Link>
          </nav>
        ) : null}
        <h1 dir="auto" className="mt-2 font-display text-heading font-semibold tracking-display-lg @5xl:text-hero">{product.name}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Money amount={product.price} className="text-title font-semibold" />
          {off ? (
            <>
              <s className="text-md opacity-60">
                <Money amount={product.compareAtPrice!} />
              </s>
              <span className="rounded-pill bg-store-primary px-2.5 py-0.5 text-xs font-semibold text-store-on-primary">{tr("off", { n: off })}</span>
            </>
          ) : null}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Pill tone="green">{tr("cashOnDelivery")}</Pill>
          {low ? <Pill tone="red">{tr("onlyLeft", { n: product.stock })}</Pill> : null}
          {soldOut ? <Pill tone="red">{tr("soldOut")}</Pill> : null}
        </div>

        {product.colors.length > 1 ? (
          <fieldset className="mt-6">
            <legend className="text-sm opacity-75">
              {tr("color")} · <span className="font-semibold opacity-100">{color.name}</span>
            </legend>
            <div className="mt-2.5 flex flex-wrap gap-3">
              {product.colors.map((c) => (
                <label key={c.name} className="cursor-pointer" title={c.name}>
                  <input
                    type="radio"
                    name={`color-${product.id}`}
                    className="peer sr-only"
                    checked={c.name === color.name}
                    onChange={() => {
                      setColor(c);
                      // Without photos, each colour has its own artwork slide.
                      if (!product.images.length) scrollTo(product.colors.indexOf(c));
                    }}
                  />
                  <span className="sr-only">{c.name}</span>
                  <span
                    aria-hidden
                    className="block size-9 rounded-full border border-ink/15 ring-ink ring-offset-2 ring-offset-store-bg peer-checked:ring-2 peer-focus-visible:outline-2 peer-focus-visible:outline-focus"
                    style={{ background: isSafeColor(c.hex) ? c.hex : undefined }}
                  />
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        {product.sizes.length ? (
          <fieldset id="size-picker" className="mt-6">
            <legend className="text-sm opacity-75">
              {tr("size")}
              {size ? <> · <span className="font-semibold opacity-100">{size}</span></> : null}
            </legend>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {product.sizes.map((s) => (
                <label key={s} className="cursor-pointer">
                  <input type="radio" name={`size-${product.id}`} className="peer sr-only" checked={s === size} onChange={() => setSize(s)} />
                  <span className="flex h-10 min-w-12 items-center justify-center rounded-input border border-ink/20 px-3 text-sm font-medium peer-checked:border-ink peer-checked:bg-ink peer-checked:text-paper peer-focus-visible:outline-2 peer-focus-visible:outline-focus hover:border-ink">
                    {s}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        {error ? (
          <p role="alert" className="mt-4 rounded-row bg-red-wash px-4 py-2.5 text-sm text-red">
            {error}
          </p>
        ) : null}

        {/* Phones: pinned to the bottom of the screen (the frame, in the editor). Desktop: inline. */}
        <div
          data-fixed-bar={preview ? undefined : ""}
          className={cx(
            "z-30 border-t border-line bg-card px-5 pt-3 pb-[max(--spacing(3),env(safe-area-inset-bottom))] @5xl:static @5xl:mt-6 @5xl:border-0 @5xl:bg-transparent @5xl:p-0",
            preview ? "sticky bottom-0 -mx-5 mt-6 @3xl:mx-0" : "fixed inset-x-0 bottom-0",
          )}
        >
          <div className="mx-auto flex max-w-xl items-center gap-3 @5xl:max-w-none">
            <QuantityStepper label={tr("quantity", { name: product.name })} value={qty} onChange={setQty} max={Math.max(1, Math.min(99, product.stock))} />
            <button type="button" className={storeButtonClass("solid", false, "flex-1 disabled:opacity-50", "lg")} disabled={soldOut || pending} onClick={() => add("/cart")}>
              {soldOut ? tr("soldOut") : pending ? tr("adding") : tr("addToCart", { price: formatMoney(product.price * qty) })}
            </button>
          </div>
        </div>
        {settings.showBuyNow && !soldOut ? (
          <button type="button" className={storeButtonClass("outline", false, "mt-3 hidden w-full @5xl:flex", "lg")} disabled={pending} onClick={() => add("/checkout")}>
            {tr("buyNow")}
          </button>
        ) : null}

        {settings.showDelivery ? (
          <div className="mt-6 rounded-row border border-line bg-card">
            <button type="button" aria-expanded={cityOpen} onClick={() => setCityOpen((o) => !o)} className="flex w-full items-center gap-3 px-4 py-3.5 text-start">
              <Truck aria-hidden className="size-5 shrink-0 stroke-[1.75] text-green" />
              <span className="min-w-0 flex-1">
                <span className="block text-md font-semibold">{tr("deliverTo", { city })}</span>
                <span className="block text-xs text-mute">{tr("arrivesIn", { days: tr(deliveryDaysKey(city)) })}</span>
              </span>
              <ChevronDown aria-hidden className={cx("size-4 text-mute transition-transform", cityOpen && "rotate-180")} />
            </button>
            {cityOpen ? (
              <div className="border-t border-line px-4 py-3">
                <SelectField label={tr("yourCity")} size="sm" value={city} onChange={(e) => setCity(e.target.value)} options={cities.map((c) => ({ value: c, label: c }))} />
              </div>
            ) : null}
          </div>
        ) : null}

        {settings.showTrust ? (
          <ul className="mt-4 grid gap-2 text-sm @xl:grid-cols-2">
            <li className="flex items-center gap-2.5 rounded-row bg-green-soft px-4 py-3 text-green">
              <Banknote aria-hidden className="size-4 shrink-0" /> {tr("payRiderShort")}
            </li>
            <li className="flex items-center gap-2.5 rounded-row bg-card px-4 py-3">
              <RefreshCw aria-hidden className="size-4 shrink-0" /> {tr("easyReturns")}
            </li>
          </ul>
        ) : null}

        {settings.showDescription && product.description.trim() ? (
          <section className="mt-8 border-t border-ink/10 pt-6">
            <h2 className="text-md font-semibold">{tr("description")}</h2>
            <p dir="auto" className="mt-3 text-md leading-relaxed whitespace-pre-line opacity-85">{product.description}</p>
          </section>
        ) : null}
      </div>
    </div>
  );
}
