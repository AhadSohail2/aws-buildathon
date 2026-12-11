import { Card, PageHeader, Pill, cx } from "@crackastore/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AutoRefresh } from "@/components/auto-refresh";
import { Rs, Status, TableScroll } from "@/components/bits";
import { PageFallback } from "@/components/page-fallback";
import { dashboardCtx } from "@/lib/dashboard";
import { SupplyError } from "@/lib/supply/context";
import { compareQuotes } from "@/lib/supply/rfq";
import { chooseQuoteAction } from "@/app/supply-actions";

export const metadata = { title: "Compare quotes" };

export default function ComparePage(props: PageProps<"/supply/rfqs/[id]/compare">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <Compare {...props} />
    </Suspense>
  );
}

async function Compare({ params }: PageProps<"/supply/rfqs/[id]/compare">) {
  const { id } = await params;
  const ctx = await dashboardCtx(`/supply/rfqs/${id}/compare`);
  const { rfq, comparison } = await compareQuotes(ctx, id).catch((e) => {
    if (e instanceof SupplyError && e.status === 404) notFound();
    throw e;
  });
  const decided = rfq.orders.some((o) => o.status !== "cancelled");
  const canChoose = ["collecting", "negotiating", "ready_for_decision"].includes(rfq.status) && !decided;
  const live = ["sent", "collecting", "negotiating"].includes(rfq.status);

  return (
    <>
      <PageHeader
        eyebrow={
          <>
            <Link href={`/supply/rfqs/${rfq.id}`} className="underline-offset-2 hover:underline">
              RFQ-{rfq.number}
            </Link>{" "}
            / Compare
          </>
        }
        title="Compare quotes"
        actions={<AutoRefresh active={live} />}
      >
        <Status status={rfq.status} />
        <Pill tone="neutral" dot={false}>
          {rfq.quantity} pcs · max <Rs paisa={rfq.maxPrice} /> / pc
        </Pill>
      </PageHeader>

      <Card variant={comparison.recommendedQuoteId ? "highlight" : "default"} className="mt-6">
        <p className="font-semibold">{comparison.recommendation}</p>
        <p className="mt-1 text-sm text-mute">
          Landed total = price per piece × {rfq.quantity} + delivery. {live ? "Quotes are still coming in." : ""} Choosing a quote
          prepares the purchase order and asks you to approve it before anything is sent.
        </p>
      </Card>

      <div className="mt-6">
        <TableScroll minWidth={900}>
          <table className="w-full text-sm">
            <thead className="text-2xs font-semibold tracking-label text-mute uppercase">
              <tr>
                <th className="px-3 py-2 text-start">Supplier</th>
                <th className="px-3 py-2 text-end">Per piece</th>
                <th className="px-3 py-2 text-end">Delivery</th>
                <th className="px-3 py-2 text-end">Landed total</th>
                <th className="px-3 py-2 text-end">Days</th>
                <th className="px-3 py-2 text-start">Terms</th>
                <th className="px-3 py-2 text-start">Status</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line bg-card">
              {comparison.rows.map((r) => (
                <tr key={r.supplierId} className={cx(r.recommended && "bg-gold-wash")}>
                  <td className="px-3 py-3">
                    <span className="font-semibold">{r.supplierName}</span>
                    <div className="text-xs text-mute">{r.city}</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {r.recommended ? <Pill tone="new">Recommended</Pill> : null}
                      {r.cheapest ? <Pill tone="green">Cheapest</Pill> : null}
                      {r.fastest ? <Pill tone="blue">Fastest</Pill> : null}
                      {r.aboveMaxPrice ? <Pill tone="red">Above max</Pill> : null}
                      {r.minimumOrder ? <Pill tone="gold">Min order {r.minimumOrder}</Pill> : null}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-end">
                    <Rs paisa={r.unitPrice} />
                    {r.isFinal ? <div className="text-xs text-mute">final</div> : null}
                  </td>
                  <td className="px-3 py-3 text-end">
                    {r.unitPrice == null ? "—" : r.deliveryCostKnown ? r.deliveryCost === 0 ? "Free" : <Rs paisa={r.deliveryCost} /> : <span className="text-mute">not given</span>}
                  </td>
                  <td className="px-3 py-3 text-end font-semibold">
                    <Rs paisa={r.landedTotal} />
                  </td>
                  <td className="px-3 py-3 text-end font-mono">{r.deliveryDays ?? "—"}</td>
                  <td className="px-3 py-3 text-mute">{r.paymentTerms ?? "—"}</td>
                  <td className="px-3 py-3">
                    <Status status={r.status} />
                  </td>
                  <td className="px-3 py-3 text-end">
                    {canChoose && r.quoteId && r.unitPrice != null ? (
                      <ActionForm action={chooseQuoteAction}>
                        <input type="hidden" name="id" value={rfq.id} />
                        <input type="hidden" name="quoteId" value={r.quoteId} />
                        <SubmitButton size="sm" variant={r.recommended ? "gold" : "secondary"}>
                          {r.aboveMaxPrice ? "Choose anyway" : "Choose"}
                        </SubmitButton>
                      </ActionForm>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </div>
      {decided ? (
        <p className="mt-4 text-sm">
          An order was prepared from this RFQ. <Link href={`/supply/rfqs/${rfq.id}`} className="underline">See it on the RFQ</Link>.
        </p>
      ) : null}
    </>
  );
}
