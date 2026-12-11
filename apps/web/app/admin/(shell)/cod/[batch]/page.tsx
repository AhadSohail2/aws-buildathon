import { COURIERS, Card, CardTitle, CourierChip, EmptyState, Money, PageHeader, Pill, StatCard } from "@crackastore/ui";
import { ArrowLeft, Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { adminRepository } from "@/lib/data/tenant";
import { formatDateTime, formatShortDate } from "@/lib/format";
import { settlementPill } from "../batches-table";
import { DisputeActions } from "../dispute-actions";
import { BatchPayment } from "./batch-payment";

export async function generateMetadata({ params }: PageProps<"/admin/cod/[batch]">): Promise<Metadata> {
  return { title: `Batch ${decodeURIComponent((await params).batch)}` };
}

export default async function BatchPage({ params }: PageProps<"/admin/cod/[batch]">) {
  const batchId = decodeURIComponent((await params).batch).slice(0, 80);
  const repo = await adminRepository();
  const b = await repo.getSettlement(batchId);
  if (!b) notFound();
  const courierName = COURIERS[b.courier].name;
  const pill = settlementPill(b);
  const open = b.disputes.filter((d) => !d.resolvedAt);
  const resolved = b.disputes.filter((d) => d.resolvedAt);
  const short = open.flatMap((d) => d.parcels).reduce((s, p) => s + p.amount, 0);

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/cod" className="inline-flex items-center gap-1.5 self-start text-sm text-mute hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> COD ledger
      </Link>
      <PageHeader
        eyebrow={`${courierName} · week of ${b.weekOf ? formatShortDate(b.weekOf) : "—"}`}
        title={`Batch ${b.batch}`}
        actions={<BatchPayment batch={b} />}
      >
        <Pill tone={pill.tone}>{pill.label}</Pill>
        <CourierChip courier={b.courier} />
      </PageHeader>

      <section aria-label="Totals" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard variant="hero" label="Expected" value={<Money amount={b.expected} variant="inherit" />} sub={`${b.parcels ?? 0} parcels`} />
        <StatCard label="Collected by courier" value={<Money amount={b.collected ?? 0} variant="inherit" />} sub="cash from customers" />
        <StatCard label="Remitted to you" value={<Money amount={b.remitted} variant="inherit" />} sub={b.paidAt ? `recorded ${formatShortDate(b.paidAt)}` : "not paid yet"} />
        <StatCard
          variant={b.expected - b.remitted > 0 ? "danger" : "default"}
          label="Outstanding"
          value={<Money amount={Math.max(0, b.expected - b.remitted)} variant="inherit" />}
          sub={short ? `Rs ${(short / 100).toLocaleString("en-US")} disputed` : "nothing disputed"}
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <Card>
          <CardTitle>Short parcels</CardTitle>
          {open.length ? (
            <ul className="mt-3">
              {open.flatMap((d) => d.parcels).map((p) => (
                <li key={p.orderNumber} className="border-t border-line first:border-t-0">
                  <Link href={`/admin/orders/${p.orderNumber}`} className="flex items-center justify-between gap-3 py-3.5 hover:bg-paper/60">
                    <span>
                      <span className="block font-mono text-sm font-medium">#{p.orderNumber}</span>
                      <span className="block text-xs text-mute">Delivered {formatShortDate(p.deliveredAt)} · scanned delivered, no cash reported</span>
                    </span>
                    <Money amount={p.amount} className="text-sm text-red" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Nothing short" className="py-8">
              {resolved.length ? "The courier settled the earlier shortfall." : "Every parcel in this batch is accounted for."}
            </EmptyState>
          )}
          <p className="mt-4 border-t border-line pt-4 text-sm text-mute">
            See every delivered {courierName} parcel in{" "}
            <Link href={`/admin/orders?view=delivered&courier=${b.courier}`} className="text-blue hover:underline">
              Orders
            </Link>
            .
          </p>
        </Card>

        <div className="flex flex-col gap-5">
          <Card>
            <CardTitle>Payment</CardTitle>
            <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm">
              <dt className="text-mute">Status</dt>
              <dd>{pill.label}</dd>
              <dt className="text-mute">Recorded</dt>
              <dd>{b.paidAt ? formatDateTime(b.paidAt) : "—"}</dd>
              <dt className="text-mute">Reference</dt>
              <dd className="font-mono">{b.reference ?? "—"}</dd>
              <dt className="text-mute">Note</dt>
              <dd className="whitespace-pre-line">{b.note ?? "—"}</dd>
            </dl>
            <Link
              href={`/admin/cod/export?batch=${encodeURIComponent(b.batch)}`}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-blue hover:underline"
            >
              <Download aria-hidden className="size-4" /> Download batch CSV
            </Link>
          </Card>
          {open.length ? (
            <Card variant="danger">
              <CardTitle>Dispute</CardTitle>
              <p className="mt-1 text-sm text-mute">
                {courierName} owes <Money amount={short} variant="inherit" /> on this batch.
              </p>
              <DisputeActions courierName={courierName} batch={b.batch} alreadyOpen={open.some((d) => Boolean(d.openedAt))} />
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
