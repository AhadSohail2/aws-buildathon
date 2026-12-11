"use client";

import { Field, Meter, Money, QuantityStepper, formatMoney } from "@crackastore/ui";
import { Banknote, ShoppingBag, Tag, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { setCartQty } from "@/lib/storefront/actions";
import { setBagCount } from "@/components/storefront/bag-count";
import { storeButtonClass } from "@/components/storefront/sections";
import { ProductMedia } from "@/components/product-media";
import type { StoreCart } from "@/lib/storefront/cart";
import { translator, type Locale } from "@/lib/i18n/messages";

export function CartView({ host, cart, locale }: { host: string; cart: StoreCart; locale: Locale }) {
  const tr = translator(locale);
  const [lines, setLines] = useState(cart.lines);
  const [promo, setPromo] = useState("");
  const [promoMsg, setPromoMsg] = useState<string | null>(null);

  const subtotal = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const freeDelivery = cart.freeDeliveryOver > 0 && subtotal >= cart.freeDeliveryOver;
  const delivery = lines.length === 0 || freeDelivery ? 0 : cart.deliveryFee;
  const total = subtotal + delivery;
  const missing = Math.max(0, cart.freeDeliveryOver - subtotal);
  const count = lines.reduce((s, l) => s + l.qty, 0);

  // The header badge reads this; the server cart is the source of truth.
  useEffect(() => setBagCount(count), [count]);

  const [, startTransition] = useTransition();
  const setQty = (productId: string, variant: string, qty: number) => {
    // Optimistic: update now, persist in the background.
    setLines((ls) =>
      qty <= 0
        ? ls.filter((l) => !(l.productId === productId && l.variant === variant))
        : ls.map((l) => (l.productId === productId && l.variant === variant ? { ...l, qty } : l)),
    );
    startTransition(() => setCartQty(host, productId, variant, qty));
  };

  if (lines.length === 0) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-5 py-20 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-card">
          <ShoppingBag aria-hidden className="size-7 stroke-[1.5]" />
        </span>
        <h1 className="mt-5 font-display text-heading font-semibold tracking-display">{tr("yourBag")}</h1>
        <p className="mt-2 text-md opacity-75">{tr("bagEmpty")}</p>
        <Link href="/collections/all" className={storeButtonClass("solid", false, "mt-6")}>
          {tr("keepShopping")}
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-8 md:px-8 lg:grid-cols-[1fr_380px] lg:py-12">
      <div>
        <h1 className="font-display text-heading font-semibold tracking-display md:text-hero">
          {tr("yourBag")} <span className="font-sans text-md font-normal opacity-60">· {count === 1 ? tr("oneItem") : tr("items", { n: count })}</span>
        </h1>

        {cart.freeDeliveryOver > 0 ? (
          <div className="mt-5 rounded-row bg-gold-wash px-4 py-3">
            <p className="text-sm font-medium" aria-live="polite">
              {freeDelivery ? tr("freeDeliveryUnlocked") : tr("addMoreForFree", { amount: formatMoney(missing) })}
            </p>
            <Meter className="mt-2" size="md" tone="store" value={subtotal} max={cart.freeDeliveryOver} label={tr("addMoreForFree", { amount: formatMoney(missing) })} />
          </div>
        ) : null}

        <ul className="mt-5 flex flex-col divide-y divide-ink/10 border-y border-ink/10">
          {lines.map((l) => (
            <li key={l.productId + l.variant} className="flex gap-4 py-4">
              <Link href={`/products/${l.slug}`} className="block size-24 shrink-0 overflow-hidden rounded-input bg-sand/40 md:size-28">
                <ProductMedia image={l.image} art={l.art} alt={l.name} sizes="112px" className="size-full" />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/products/${l.slug}`} dir="auto" className="text-md font-semibold hover:underline">
                      {l.name}
                    </Link>
                    <p className="text-xs opacity-65">{l.variant}</p>
                  </div>
                  <Money amount={l.qty * l.unitPrice} className="text-md font-semibold" />
                </div>
                <div className="mt-auto flex items-center justify-between pt-3">
                  <QuantityStepper size="sm" min={0} max={Math.max(l.qty, Math.min(99, l.stock))} label={tr("quantity", { name: l.name })} value={l.qty} onChange={(q) => setQty(l.productId, l.variant, q)} />
                  <button type="button" onClick={() => setQty(l.productId, l.variant, 0)} className="inline-flex items-center gap-1.5 text-xs opacity-65 hover:underline hover:opacity-100">
                    <Trash2 aria-hidden className="size-3.5" /> {tr("remove")}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <aside aria-label={tr("orderSummary")} className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-card border border-line bg-card p-5">
          <h2 className="text-lg font-semibold">{tr("orderSummary")}</h2>
          <form
            className="mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              setPromoMsg(promo.trim() ? tr("promoInvalid", { code: promo.trim() }) : null);
            }}
          >
            <Field
              label={tr("promoCode")}
              hideLabel
              placeholder={tr("promoCode")}
              prefix={<Tag aria-hidden />}
              value={promo}
              onChange={(e) => setPromo(e.target.value)}
              error={promoMsg ?? undefined}
              suffix={
                <button type="submit" className="text-sm font-semibold text-store-primary">
                  {tr("apply")}
                </button>
              }
            />
          </form>
          <dl className="mt-4 flex flex-col gap-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-mute">{tr("subtotal")}</dt>
              <dd><Money amount={subtotal} /></dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-mute">{tr("delivery")}</dt>
              <dd>{delivery === 0 ? <span className="text-green">{tr("free")}</span> : <Money amount={delivery} />}</dd>
            </div>
          </dl>
          <p className="mt-4 flex items-start gap-2.5 rounded-row bg-green-soft px-4 py-3 text-sm text-green">
            <Banknote aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75]" />
            {tr("payRider")}
          </p>
          {/* Mobile: fixed to the bottom. Desktop: in the summary card. */}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card px-5 pt-3 pb-[max(--spacing(3),env(safe-area-inset-bottom))] lg:static lg:mt-4 lg:border-0 lg:p-0">
            <div className="flex items-end justify-between border-line lg:border-t lg:pt-4">
              <p className="text-sm text-mute">{tr("total")}</p>
              <Money amount={total} variant="display" className="text-heading" />
            </div>
            <Link href="/checkout" className={storeButtonClass("solid", false, "mt-3 w-full", "lg")}>
              {tr("checkout")}
            </Link>
          </div>
        </div>
        <Link href="/collections/all" className="mt-4 block text-center text-sm underline underline-offset-4 opacity-75 hover:opacity-100">
          {tr("keepShopping")}
        </Link>
      </aside>
    </div>
  );
}
