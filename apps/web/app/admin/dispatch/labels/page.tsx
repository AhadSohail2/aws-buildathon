import { COURIERS, Money } from "@crackastore/ui";
import bwipjs from "bwip-js/node";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PrintButton } from "./print-button";
import { getAdminContext } from "@/lib/data/tenant";
import { formatShortDate, orderTotal } from "@/lib/format";

export const metadata: Metadata = { title: "Shipping labels" };

/** Code 128 as an <img> data URL — generated here, never injected as HTML. */
function barcode(text: string) {
  const svg = bwipjs.toSVG({ bcid: "code128", text, height: 14, includetext: false, paddingwidth: 0 });
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export default function LabelsPage({ searchParams }: PageProps<"/admin/dispatch/labels">) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-mute">Preparing labels…</p>}>
      <Labels searchParams={searchParams} />
    </Suspense>
  );
}

async function Labels({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const numbers = String(sp.orders ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 200);
  const { tenant, repo } = await getAdminContext();
  const [orders, accounts] = await Promise.all([repo.listOrders(), repo.listCourierAccounts()]);
  const chosen = numbers.length
    ? orders.filter((o) => numbers.includes(o.number) && o.trackingNo)
    : orders.filter((o) => o.status === "booked" && o.trackingNo);

  return (
    <div className="min-h-dvh bg-sand/50 print:bg-card">
      <style>{`@page { size: 4in 6in; margin: 0; } @media print { .label { break-after: page; box-shadow: none !important; border: 0 !important; } }`}</style>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-card px-6 py-4 print:hidden">
        <div>
          <p className="font-display text-title font-semibold">{chosen.length} shipping labels · 4×6</p>
          <p className="text-sm text-mute">Set the printer to 4×6 in, no margins.</p>
        </div>
        <PrintButton disabled={chosen.length === 0} />
      </header>

      {chosen.length === 0 ? (
        <p className="p-8 text-sm text-mute">No booked parcels to print. Book orders in Dispatch first.</p>
      ) : (
        <div className="flex flex-wrap justify-center gap-6 p-6 print:block print:p-0">
          {chosen.map((o) => {
            const courier = COURIERS[o.courier!];
            const pickup = accounts.find((a) => a.courier === o.courier)?.secondField.value;
            return (
              <article
                key={o.id}
                className="label flex h-[6in] w-[4in] flex-col gap-2 border border-line bg-card p-[0.2in] text-ink shadow-card"
                aria-label={`Label for order ${o.number}`}
              >
                <div className="flex items-center justify-between border-b-2 border-ink pb-1.5">
                  <span className="text-lg font-bold">{courier.name}</span>
                  <span className="font-mono text-xs">{formatShortDate(o.placedAt)}</span>
                </div>

                <div className="border-b border-ink pb-2 text-center">
                  {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG data URL */}
                  <img src={barcode(o.trackingNo!)} alt={`Tracking barcode ${o.trackingNo}`} className="mx-auto h-16 w-full object-contain" />
                  <p className="mt-1 font-mono text-md font-semibold tracking-wider">{o.trackingNo}</p>
                </div>

                <div className="flex items-center justify-between rounded-segment bg-ink px-3 py-2 text-paper">
                  <span className="text-sm font-semibold">COLLECT COD</span>
                  <Money amount={orderTotal(o)} variant="display" className="text-heading" />
                </div>

                <div className="flex-1 border-b border-ink pb-2">
                  <p className="text-2xs font-bold tracking-label uppercase">Deliver to</p>
                  <p className="text-lg font-bold">{o.customer.name}</p>
                  <p className="font-mono text-sm">{o.customer.phone}</p>
                  <p className="mt-1 text-sm leading-snug">{o.customer.address}</p>
                  <p className="mt-1 text-lg font-bold uppercase">{o.cityMatch ?? o.customer.city}</p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="font-bold uppercase">From</p>
                    <p>{tenant.name}</p>
                    {pickup ? <p className="text-mute">{pickup}</p> : null}
                  </div>
                  <div className="text-end">
                    <p className="font-bold uppercase">Order</p>
                    <p className="font-mono">#{o.number}</p>
                    <p className="font-mono">{o.weightKg.toFixed(1)} kg · {o.lines.reduce((s, l) => s + l.qty, 0)} pcs</p>
                  </div>
                </div>
                {/* Order-number barcode: what the Dispatch scanner reads at handover. */}
                {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG data URL */}
                <img src={barcode(String(o.number))} alt={`Order barcode ${o.number}`} className="mx-auto h-8 w-40 object-contain" />
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
