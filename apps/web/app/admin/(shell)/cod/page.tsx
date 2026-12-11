import {
  ButtonLink,
  COURIERS,
  Card,
  CardTitle,
  EmptyState,
  FilterTabs,
  Money,
  PageHeader,
  Pagination,
  Pill,
  PipelineBar,
  StatCard,
  CourierBadge,
  type CourierId,
} from "@crackastore/ui";
import { Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LinkSelect } from "@/components/admin/link-select";
import { adminRepository } from "@/lib/data/tenant";
import type { SettlementView } from "@/lib/data/types";
import { formatShortDate } from "@/lib/format";
import { BatchesTable } from "./batches-table";
import { DisputeActions } from "./dispute-actions";

export const metadata: Metadata = { title: "COD ledger" };

const PER_PAGE = 20;
const VIEWS: Array<{ id: SettlementView; label: string }> = [
  { id: "all", label: "All batches" },
  { id: "scheduled", label: "Scheduled" },
  { id: "mismatch", label: "Mismatch" },
  { id: "paid", label: "Paid" },
];
const COURIER_IDS = Object.keys(COURIERS) as CourierId[];

type Query = { view: SettlementView; courier?: CourierId; page: number };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function href(q: Query, patch: Partial<Query> = {}) {
  const next = { ...q, ...patch, ...("page" in patch ? {} : { page: 1 }) };
  const p = new URLSearchParams();
  if (next.view !== "all") p.set("view", next.view);
  if (next.courier) p.set("courier", next.courier);
  if (next.page > 1) p.set("page", String(next.page));
  const s = p.toString();
  return s ? `/admin/cod?${s}` : "/admin/cod";
}

export default async function CodLedgerPage({ searchParams }: PageProps<"/admin/cod">) {
  const sp = await searchParams;
  const viewParam = one(sp.view);
  const courierParam = one(sp.courier);
  const pageParam = Number(one(sp.page));
  const query: Query = {
    view: VIEWS.some((v) => v.id === viewParam) ? (viewParam as SettlementView) : "all",
    courier: COURIER_IDS.includes(courierParam as CourierId) ? (courierParam as CourierId) : undefined,
    page: Number.isInteger(pageParam) && pageParam > 1 ? pageParam : 1,
  };

  const repo = await adminRepository();
  const [summary, batches, counts, disputes] = await Promise.all([
    repo.getCodSummary(),
    repo.listSettlements({ view: query.view, courier: query.courier }, { take: PER_PAGE, skip: (query.page - 1) * PER_PAGE }),
    repo.countSettlementViews({ courier: query.courier }),
    repo.listDisputes(),
  ]);

  if (!summary && counts.all === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Money" title="Know who owes you what." />
        <Card>
          <CardTitle>No COD yet</CardTitle>
          <p className="mt-1 text-sm text-mute">Your ledger fills in as soon as your first parcel is delivered.</p>
        </Card>
      </div>
    );
  }

  const total = counts[query.view];
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const firstDispute = disputes[0];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={summary ? `Money · Week of ${formatShortDate(summary.weekOf + "T12:00:00+05:00")}` : "Money"}
        title="Know who owes you what."
        actions={
          <ButtonLink href="/admin/cod/export" variant="secondary" icon={<Download aria-hidden />}>
            Export for accountant
          </ButtonLink>
        }
      />

      {summary ? (
      <>
      <section aria-label="Totals" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard variant="hero" label="Expected" value={<Money amount={summary.expected} variant="inherit" />} sub={`across ${summary.parcels} parcels`} />
        <StatCard label="Remitted to you" value={<Money amount={summary.remitted} variant="inherit" />} sub={`${summary.courierCount} couriers · paid weekly`} />
        <StatCard label="Held by couriers" value={<Money amount={summary.heldByCouriers} variant="inherit" />} sub="collected, not yet paid out" />
        <StatCard
          variant="danger"
          label="Short or disputed"
          value={<Money amount={summary.short} variant="inherit" />}
          sub={firstDispute ? `${COURIERS[firstDispute.courier].name} · batch ${firstDispute.batch}${disputes.length > 1 ? ` +${disputes.length - 1} more` : ""}` : "Nothing disputed"}
        />
      </section>

      <Card>
        <CardTitle>Where your COD money is</CardTitle>
        <p className="mt-1 text-sm text-mute">Every rupee from checkout to your bank, per parcel.</p>
        <PipelineBar
          className="mt-5"
          format="money"
          label="COD money flow"
          segments={[
            { key: "remitted", label: "Remitted to you", value: summary.remitted, tone: "green" },
            { key: "held", label: "Held by couriers", value: summary.heldByCouriers, tone: "blue" },
            { key: "customers", label: "Still with customers", value: summary.withCustomers, tone: "gold" },
            { key: "short", label: "Short", value: summary.short, tone: "red" },
          ]}
        />
      </Card>
      </>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Settlement batches</CardTitle>
            <LinkSelect
              label="Courier"
              className="w-44"
              value={query.courier ?? ""}
              options={[
                { value: "", label: "All couriers", href: href(query, { courier: undefined }) },
                ...COURIER_IDS.map((c) => ({ value: c, label: COURIERS[c].name, icon: <CourierBadge courier={c} size="sm" />, href: href(query, { courier: c }) })),
              ]}
            />
          </div>
          <FilterTabs
            className="mt-4"
            label="Batch status"
            tabs={VIEWS.map((v) => ({ href: href(query, { view: v.id }), label: v.label, count: counts[v.id], active: query.view === v.id }))}
          />
          <div className="mt-4">
            {batches.length ? (
              <BatchesTable batches={batches} disputed={disputes.map((d) => d.batch)} />
            ) : (
              <EmptyState title="No batches here">Try another status or courier.</EmptyState>
            )}
          </div>
          <Pagination
            className="mt-4"
            page={query.page}
            perPage={PER_PAGE}
            total={total}
            prevHref={query.page > 1 ? href(query, { page: query.page - 1 }) : undefined}
            nextHref={query.page < pages ? href(query, { page: query.page + 1 }) : undefined}
          />
        </Card>

        <div className="flex flex-col gap-5">
          {disputes.map((d) => {
            const courierName = COURIERS[d.courier].name;
            const short = d.parcels.reduce((s, p) => s + p.amount, 0);
            return (
              <Card key={d.id ?? d.batch} variant="danger" className="flex flex-col">
                <Pill tone="red" className="self-start">
                  Needs review
                </Pill>
                <CardTitle className="mt-3">
                  {courierName} is short by <Money amount={short} variant="inherit" />
                </CardTitle>
                <p className="mt-1.5 text-sm text-mute">
                  {d.parcels.length === 1 ? "One parcel was" : `${d.parcels.length} parcels were`} scanned delivered in batch{" "}
                  <Link href={`/admin/cod/${encodeURIComponent(d.batch)}`} className="font-mono underline-offset-2 hover:underline">
                    {d.batch}
                  </Link>
                  , but no cash was reported.
                </p>
                <ul className="mt-4 flex-1">
                  {d.parcels.map((p) => (
                    <li key={p.orderNumber} className="border-t border-line">
                      <Link href={`/admin/orders/${p.orderNumber}`} className="flex items-start justify-between py-4 hover:bg-red-wash/40">
                        <span>
                          <span className="block font-mono text-sm font-medium">#{p.orderNumber}</span>
                          <span className="block text-xs text-mute">Delivered {formatShortDate(p.deliveredAt)} · scan proof</span>
                        </span>
                        <Money amount={p.amount} className="text-sm text-red" />
                      </Link>
                    </li>
                  ))}
                </ul>
                <DisputeActions courierName={courierName} batch={d.batch} alreadyOpen={Boolean(d.openedAt)} />
              </Card>
            );
          })}
          {disputes.length === 0 ? (
            <Card variant="success" padding="md">
              <p className="font-semibold">No open disputes</p>
              <p className="mt-1 text-sm">Every delivered parcel has been paid for or is still in a scheduled batch.</p>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
