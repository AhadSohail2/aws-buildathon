import { Money, Pill, Timeline, buttonClassName, formatMoney } from "@crackastore/ui";
import { Check, MessageCircle, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ClearBag } from "@/components/storefront/clear-bag";
import { storeButtonClass } from "@/components/storefront/sections";
import { StripeArt } from "@/components/stripe-art";
import { formatDay, formatTime, orderTotal, relativeDay } from "@/lib/format";
import { repositoryFor } from "@/lib/data/tenant";
import { loadStore } from "@/lib/storefront/data";
import { whatsappHref } from "@/lib/storefront/catalog";
import { translator } from "@/lib/i18n/messages";

export const metadata: Metadata = { title: "Your order", robots: { index: false } };

export default function TrackingPage({ params }: PageProps<"/sites/[host]/orders/[id]">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy />}>
      <Tracking params={params} />
    </Suspense>
  );
}

async function Tracking({ params }: { params: Promise<{ host: string; id: string }> }) {
  // Per-request: a private order.
  await connection();
  const { host, id } = await params;
  const { tenant } = await loadStore(host);
  const repo = repositoryFor(tenant);
  // Unguessable public id, scoped to this store's tenant.
  const order = await repo.getOrderByPublicId(id);
  if (!order) notFound();

  const now = repo.now();
  const tr = translator(tenant.settings.language);
  const total = orderTotal(order);

  const steps = order.events.map((e) => ({
    id: e.id,
    status: e.status,
    title: e.title.startsWith("Delivered") ? tr("deliveredPay", { amount: formatMoney(total) }) : e.title,
    metaMono: e.title.startsWith("Handed") && Boolean(order.trackingNo),
    meta:
      e.title.startsWith("Handed") && order.trackingNo
        ? tr("tracking", { no: order.trackingNo })
        : e.at
          ? `${relativeDay(e.at, now)} · ${formatTime(e.at)}`
          : e.expected
            ? relativeDay(e.expected, now) === "Tomorrow"
              ? tr("tomorrow")
              : formatDay(e.expected)
            : undefined,
  }));

  const message = `Updates for my order #${order.number} from ${tenant.name}`;
  const wa = whatsappHref(tenant.settings.whatsapp, message) ?? `https://wa.me/?text=${encodeURIComponent(message)}`;
  const subtotal = order.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);

  return (
    <div>
      <ClearBag />
      <div className="mx-auto w-full max-w-5xl px-5 py-8 md:px-8 lg:py-12">
        <section className="rounded-card bg-store-primary px-6 pt-8 pb-7 text-store-on-primary md:px-10 md:py-10">
          <span className="flex size-13 items-center justify-center rounded-full bg-store-on-primary text-store-primary">
            <Check aria-hidden className="size-6 stroke-3" />
          </span>
          <h1 className="mt-5 font-display text-hero font-semibold tracking-display-lg">{tr("orderPlaced")}</h1>
          <p className="mt-1.5 text-sm opacity-85 md:text-md">{tr("keepReady", { number: order.number, amount: formatMoney(total) })}</p>
          {order.eta ? (
            <Pill tone="onStore" size="md" className="mt-4">
              {tr("arrives", { day: formatDay(order.eta) })}
            </Pill>
          ) : null}
        </section>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
          <section>
            <h2 className="font-display text-title font-semibold tracking-display">{tr("parcelJourney")}</h2>
            <Timeline className="mt-4" label={tr("parcelJourney")} steps={steps} />
          </section>
          <aside className="flex flex-col gap-4">
            <div className="rounded-card border border-line bg-card p-5">
              <h2 className="text-lg font-semibold">{tr("orderSummary")}</h2>
              <ul className="mt-3 flex flex-col gap-3">
                {order.lines.map((l, i) => (
                  <li key={i} className="flex items-center gap-3">
                    <StripeArt art={l.art} stripes={4} className="size-12 shrink-0 rounded-segment" />
                    <div className="min-w-0 flex-1">
                      <p dir="auto" className="truncate text-sm font-semibold">{l.name}</p>
                      <p className="text-xs text-mute">{tr("qtyVariant", { qty: l.qty, variant: l.variant })}</p>
                    </div>
                    <Money amount={l.qty * l.unitPrice} className="text-sm" />
                  </li>
                ))}
              </ul>
              <dl className="mt-4 flex flex-col gap-1.5 border-t border-line pt-3 text-sm">
                <div className="flex justify-between"><dt className="text-mute">{tr("subtotal")}</dt><dd><Money amount={subtotal} /></dd></div>
                <div className="flex justify-between"><dt className="text-mute">{tr("delivery")}</dt><dd><Money amount={order.deliveryFee} /></dd></div>
                <div className="flex justify-between font-semibold"><dt>{tr("total")}</dt><dd><Money amount={total} /></dd></div>
              </dl>
            </div>
            <a href={wa} target="_blank" rel="noreferrer" className={buttonClassName({ variant: "whatsapp", size: "lg", fullWidth: true })}>
              <MessageCircle aria-hidden />
              {tr("whatsappUpdates")}
            </a>
            <Link href="/collections/all" className={storeButtonClass("outline", false, "w-full")}>
              {tr("continueShopping")}
            </Link>
            <p className="flex items-center justify-center gap-1.5 text-xs text-mute">
              <ShieldCheck aria-hidden className="size-3.5" /> {tr("poweredBy")}
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
