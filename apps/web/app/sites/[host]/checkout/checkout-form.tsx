"use client";

import { Field, Money, Pill, RadioCard, SelectField, formatMoney } from "@crackastore/ui";
import { Check, ChevronLeft, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useActionState, useState, type FormEvent } from "react";
import { placeOrder, type CheckoutState } from "@/lib/storefront/actions";
import { storeButtonClass } from "@/components/storefront/sections";
import { ProductMedia } from "@/components/product-media";
import type { StoreCart } from "@/lib/storefront/cart";
import { deliveryDaysKey } from "@/lib/storefront/delivery";
import { translator, type Locale } from "@/lib/i18n/messages";

type Errors = Partial<Record<"phone" | "name" | "city" | "address", string>>;

/** Pakistani mobile: 3XX XXXXXXX (10 digits after +92). */
const PHONE = /^3\d{9}$/;

const formatIban = (iban: string) => iban.replace(/(.{4})/g, "$1 ").trim();

export type CheckoutBank = { bankName: string; accountTitle: string; iban: string };

export function CheckoutForm({
  host,
  cart,
  cities,
  locale,
  bank,
}: {
  host: string;
  locale: Locale;
  cart: StoreCart;
  cities: string[];
  bank: CheckoutBank | null;
}) {
  const tr = translator(locale);
  const [city, setCity] = useState("");
  const [clientErrors, setClientErrors] = useState<Errors>({});
  const [state, formAction, submitting] = useActionState<CheckoutState, FormData>(placeOrder.bind(null, host), {});
  const errors: Errors & { form?: string } = { ...state.errors, ...clientErrors };

  const subtotal = cart.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const delivery = subtotal >= cart.freeDeliveryOver && cart.freeDeliveryOver > 0 ? 0 : cart.deliveryFee;
  const total = subtotal + delivery;

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    const data = new FormData(e.currentTarget);
    const phone = String(data.get("phone") ?? "").replace(/\D/g, "").replace(/^92/, "").replace(/^0/, "");
    const next: Errors = {};
    if (!PHONE.test(phone)) next.phone = tr("errPhone");
    if (String(data.get("name") ?? "").trim().length < 2) next.name = tr("errName");
    if (!city) next.city = tr("errCity");
    if (String(data.get("address") ?? "").trim().length < 8) next.address = tr("errAddress");
    setClientErrors(next);
    if (Object.keys(next).length) {
      e.preventDefault();
      const first = Object.keys(next)[0];
      e.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    }
    // Valid: let the form submit to the server action, which checks everything again.
  };

  if (cart.lines.length === 0) {
    return (
      <div className="mx-auto max-w-md px-5 py-20 text-center">
        <h1 className="font-display text-heading font-semibold tracking-display">{tr("checkout")}</h1>
        <p className="mt-2 text-md opacity-75">{tr("bagEmpty")}</p>
        <Link href="/collections/all" className={storeButtonClass("solid", false, "mt-6")}>
          {tr("keepShopping")}
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} onSubmit={onSubmit} noValidate className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-6 md:px-8 lg:grid-cols-[1fr_400px] lg:py-12">
      <div>
        <Link href="/cart" className="inline-flex items-center gap-1 text-sm opacity-75 hover:underline hover:opacity-100">
          <ChevronLeft aria-hidden className="size-4 rtl:rotate-180" /> {tr("backToBag")}
        </Link>
        <h1 className="mt-2 font-display text-heading font-semibold tracking-display md:text-hero">{tr("checkout")}</h1>

        {/* Honeypot for bots; hidden from people and assistive tech. */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />

        {errors.form ? (
          <p role="alert" className="mt-4 rounded-row bg-red-wash px-4 py-3 text-sm text-red">
            {errors.form}
          </p>
        ) : null}

        <div className="mt-6 flex flex-col gap-4 rounded-card border border-line bg-card p-5 md:p-6">
          <Field label={tr("phone")} name="phone" dir="ltr" type="tel" inputMode="tel" autoComplete="tel-national" prefix="+92" placeholder="300 1234567" error={errors.phone} required />
          <Field label={tr("fullName")} name="name" autoComplete="name" error={errors.name} required />
          <SelectField
            label={tr("city")}
            name="city"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder={tr("pickCity")}
            options={cities.map((c) => ({ value: c, label: c }))}
            valid={Boolean(city)}
            error={errors.city}
            suffix={city ? <Pill tone="green" icon={<Check aria-hidden />}>{tr("deliversIn", { days: tr(deliveryDaysKey(city)) })}</Pill> : undefined}
            required
          />
          <Field label={tr("fullAddress")} name="address" autoComplete="street-address" placeholder={tr("addressPlaceholder")} error={errors.address} required />
        </div>

        <fieldset className="mt-6">
          <legend className="text-sm font-semibold">{tr("payment")}</legend>
          <div className="mt-2 flex flex-col gap-2.5">
            <RadioCard tone="store" name="payment" value="cod" defaultChecked title={tr("cashOnDelivery")} description={tr("payRiderShort")} />
            {bank ? (
              <div className="rounded-card border border-line bg-card p-4">
                <p className="text-sm font-semibold">{tr("bankTransfer")}</p>
                <p className="mt-1 text-xs opacity-75">{tr("bankTransferHint")}</p>
                <dl className="mt-3 flex flex-col gap-2.5 text-sm">
                  <BankRow label={tr("bankName")} value={bank.bankName} copyLabel={tr("copy")} copiedLabel={tr("copied")} />
                  <BankRow label={tr("accountTitle")} value={bank.accountTitle} copyLabel={tr("copy")} copiedLabel={tr("copied")} />
                  <BankRow label={tr("iban")} value={formatIban(bank.iban)} copyValue={bank.iban} mono copyLabel={tr("copy")} copiedLabel={tr("copied")} />
                </dl>
              </div>
            ) : null}
            <RadioCard tone="store" name="payment" value="online" disabled title={tr("payOnline")} description={tr("payOnlineSoon")} />
          </div>
        </fieldset>
      </div>

      <aside aria-label={tr("orderSummary")} className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-card border border-line bg-card p-5">
          <h2 className="text-lg font-semibold">{tr("orderSummary")}</h2>
          <ul className="mt-4 flex flex-col gap-3">
            {cart.lines.map((l) => (
              <li key={l.productId + l.variant} className="flex items-center gap-3">
                <span className="relative size-14 shrink-0">
                  <ProductMedia image={l.image} art={l.art} alt="" sizes="56px" className="size-full overflow-hidden rounded-segment" />
                  <span className="absolute -end-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-ink text-2xs font-semibold text-paper">{l.qty}</span>
                </span>
                <div className="min-w-0 flex-1">
                  <p dir="auto" className="truncate text-sm font-semibold">{l.name}</p>
                  <p className="text-xs text-mute">{tr("qtyVariant", { qty: l.qty, variant: l.variant })}</p>
                </div>
                <Money amount={l.qty * l.unitPrice} className="text-sm" />
              </li>
            ))}
          </ul>
          <dl className="mt-4 flex flex-col gap-2 border-t border-line pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-mute">{tr("subtotal")}</dt>
              <dd><Money amount={subtotal} /></dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-mute">{tr("delivery")}</dt>
              <dd>{delivery === 0 ? <span className="text-green">{tr("free")}</span> : <Money amount={delivery} />}</dd>
            </div>
          </dl>
          {/* Mobile: fixed to the bottom. Desktop: in the summary card. */}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card px-5 pt-3 pb-[max(--spacing(3),env(safe-area-inset-bottom))] lg:static lg:mt-4 lg:p-0 lg:pt-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-xs text-mute">{tr("totalOnDelivery")}</p>
                <p className="text-2xs text-mute">{tr("inclDelivery", { amount: formatMoney(delivery) })}</p>
              </div>
              <Money amount={total} variant="display" className="text-heading" />
            </div>
            <button type="submit" className={storeButtonClass("solid", false, "mt-3 w-full disabled:opacity-50", "lg")} disabled={submitting}>
              {submitting ? tr("placing") : tr("placeOrder")}
            </button>
          </div>
          <p className="mt-3 hidden items-center gap-1.5 text-xs text-mute lg:flex">
            <ShieldCheck aria-hidden className="size-3.5" /> {tr("secureCod")}
          </p>
        </div>
      </aside>
    </form>
  );
}

function BankRow({
  label,
  value,
  copyValue,
  mono,
  copyLabel,
  copiedLabel,
}: {
  label: string;
  value: string;
  copyValue?: string;
  mono?: boolean;
  copyLabel: string;
  copiedLabel: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <dt className="text-xs text-mute">{label}</dt>
        <dd dir="ltr" className={mono ? "truncate font-mono text-sm" : "truncate font-medium"}>
          {value}
        </dd>
      </div>
      <button
        type="button"
        className="shrink-0 text-xs font-semibold text-green hover:underline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(copyValue ?? value);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          } catch {
            /* clipboard can fail on insecure origins */
          }
        }}
      >
        {copied ? copiedLabel : copyLabel}
      </button>
    </div>
  );
}
