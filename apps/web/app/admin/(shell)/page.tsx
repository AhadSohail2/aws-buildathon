import {
  ButtonLink,
  Card,
  CardDescription,
  CardTitle,
  COURIERS,
  CourierChip,
  DataCell,
  DataRow,
  DataTable,
  Field,
  Meter,
  Money,
  PageHeader,
  Pill,
  PipelineBar,
  StatCard,
  StatusPill,
  col,
  columns,
  cx,
  type CourierId,
} from "@crackastore/ui";
import { ArrowUpRight, Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import { AutoRefresh } from "@/components/admin/auto-refresh";
import Link from "next/link";
import { adminRepository, getAdminUser } from "@/lib/data/tenant";
import { formatLongDate, greeting, minutesAgo, orderSubtotal } from "@/lib/format";

export const metadata: Metadata = { title: "Today" };

const orderCols = columns(col.fixed(64), col.fill(), col.fixed(116), col.fixed(150), col.fixed(96));

export default async function DashboardPage() {
  const repo = await adminRepository();
  const now = repo.now();
  const [user, dash, orders, settlements, onboarding] = await Promise.all([
    getAdminUser(),
    repo.getDashboard(),
    repo.listOrders(),
    repo.listSettlements(),
    repo.getOnboarding(),
  ]);

  const latest = orders.filter((o) => o.status !== "pending" && o.courier).slice(0, 5);

  // Current (not fully paid) batches per courier, for the ledger card.
  const ledger = Object.values(
    settlements
      .filter((s) => s.status !== "paid")
      .reduce<Record<string, { courier: CourierId; expected: number; remitted: number }>>((acc, s) => {
        const row = (acc[s.courier] ??= { courier: s.courier, expected: 0, remitted: 0 });
        row.expected += s.expected;
        row.remitted += s.remitted;
        return acc;
      }, {}),
  );

  const stepsDone =
    (onboarding.products > 0 ? 1 : 0) + 1 + (onboarding.connectedCouriers.length > 0 ? 1 : 0) +
    (onboarding.domainConnected ? 1 : 0) + (onboarding.testOrderPlaced ? 1 : 0);
  const attention = [
    ...dash.attention,
    ...(stepsDone < 5
      ? [{ id: "setup", tone: "mute" as const, text: `Finish setting up your store · ${stepsDone} of 5`, href: "/admin/get-started" }]
      : []),
  ];

  const trendMax = Math.max(...dash.codTrend, 1);

  return (
    <div className="flex flex-col gap-6">
      <AutoRefresh />
      <PageHeader
        eyebrow={formatLongDate(now)}
        title={`${greeting(now)}, ${user.firstName}.`}
        actions={
          <>
            <form action="/admin/orders" role="search" className="w-72">
              <Field label="Search orders, parcels, customers" hideLabel name="q" shape="pill" prefix={<Search aria-hidden />} placeholder="Search orders, parcels, customers" />
            </form>
            <ButtonLink href="/admin/orders" icon={<Plus aria-hidden />}>
              New order
            </ButtonLink>
          </>
        }
      />

      <section aria-label="Key numbers" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          variant="hero"
          label="COD waiting to be collected"
          value={<Money amount={dash.codWaiting} variant="inherit" />}
          sub={
            <>
              from {dash.codParcels} parcels
              <br />
              across {dash.codCouriers} couriers
            </>
          }
          aside={
            <span aria-hidden className="flex h-11 items-end gap-1">
              {dash.codTrend.map((v, i) => (
                <span
                  key={i}
                  className="w-2 rounded-t-badge bg-gold"
                  style={{ height: `${(v / trendMax) * 100}%`, opacity: 0.35 + (0.65 * (i + 1)) / dash.codTrend.length }}
                />
              ))}
            </span>
          }
        />
        <StatCard label="Orders today" value={dash.ordersToday} sub={<Pill tone="green">+{dash.ordersTrendPct}% vs. yesterday</Pill>} />
        <StatCard label="Out for delivery" value={dash.outForDelivery} sub={<Pill tone="blue">{dash.arrivingTonight} arriving by 8 pm</Pill>} />
        <StatCard label="Returns to review" value={dash.returnsToReview} sub={<Pill tone="red">{dash.returnsNeedCall} need a call</Pill>} />
      </section>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Parcels in motion</CardTitle>
            <CardDescription>Every courier, one timeline. Updated by background sync.</CardDescription>
          </div>
          <Pill tone="green" size="md">
            Synced {minutesAgo(dash.syncedAt, now)}
          </Pill>
        </div>
        <PipelineBar
          className="mt-5"
          label="Parcels by stage"
          segments={[
            { key: "booked", label: "Booked", value: dash.pipeline.booked, tone: "sand" },
            { key: "picked", label: "Picked up", value: dash.pipeline.picked_up, tone: "blueSoft" },
            { key: "transit", label: "In transit", value: dash.pipeline.in_transit, tone: "blue" },
            { key: "out", label: "Out for delivery", value: dash.pipeline.out_for_delivery, tone: "gold" },
            { key: "delivered", label: "Delivered", value: dash.pipeline.delivered, tone: "green" },
            { key: "returned", label: "Returned", value: dash.pipeline.returned, tone: "red" },
          ]}
        />
      </Card>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_23.75rem]">
        <Card className="flex flex-col">
          <div className="flex items-baseline justify-between">
            <CardTitle>Latest orders</CardTitle>
            <Link href="/admin/orders" className="inline-flex items-center gap-1 text-sm font-medium text-green hover:underline">
              View all <ArrowUpRight aria-hidden className="size-3.5" />
            </Link>
          </div>
          <div className="mt-3 flex-1 overflow-x-auto">
            <DataTable label="Latest orders" columns={orderCols} className="min-w-160 gap-0">
              {latest.map((o) => (
                <DataRow key={o.id} divided>
                  <DataCell mono muted>
                    <Link href={`/admin/orders/${o.number}`} className="hover:text-ink hover:underline">
                      #{o.number}
                    </Link>
                  </DataCell>
                  <DataCell>
                    <p className="truncate font-semibold">{o.customer.name}</p>
                    <p className="truncate text-xs text-mute">{o.customer.city}</p>
                  </DataCell>
                  <DataCell>{o.courier ? <CourierChip courier={o.courier} /> : null}</DataCell>
                  <DataCell>{o.status !== "pending" ? <StatusPill status={o.status} /> : null}</DataCell>
                  <DataCell align="end">
                    <Money amount={orderSubtotal(o)} />
                  </DataCell>
                </DataRow>
              ))}
            </DataTable>
          </div>
          {dash.readyToShip > 0 ? (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-row bg-gold-soft px-5 py-3.5">
              <p className="text-base">
                {dash.readyToShip} orders are packed and ready to ship. Book all with one click.
              </p>
              <ButtonLink href="/admin/dispatch">Open dispatch station</ButtonLink>
            </div>
          ) : null}
        </Card>

        <div className="flex flex-col gap-5">
          <Card>
            <CardTitle>COD ledger</CardTitle>
            <ul className="mt-4 flex flex-col gap-4">
              {ledger.map((row) => {
                const pct = row.expected ? Math.round((row.remitted / row.expected) * 100) : 0;
                return (
                  <li key={row.courier}>
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="font-medium">{COURIERS[row.courier].name}</span>
                      <Money amount={row.expected} className="text-sm" />
                    </div>
                    <Meter className="mt-2" value={row.remitted} max={row.expected} label={`${row.courier} remitted`} valueText={`${pct}% remitted`} />
                    <p className="mt-1.5 text-xs text-mute">{pct}% remitted to you</p>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card variant="highlight">
            <CardTitle>Needs attention</CardTitle>
            <ul className="mt-4 flex flex-col gap-2.5">
              {attention.map((a) => (
                <li key={a.id}>
                  <Link
                    href={a.href}
                    className="flex min-h-11 items-center gap-3 rounded-input bg-card px-4 py-2.5 text-sm font-medium hover:bg-paper"
                  >
                    <span
                      aria-hidden
                      className={cx("size-2 shrink-0 rounded-full", a.tone === "red" ? "bg-red" : a.tone === "gold" ? "bg-gold" : "bg-mute")}
                    />
                    <span className="flex-1">{a.text}</span>
                    <ArrowUpRight aria-hidden className="size-4 stroke-[1.75] text-mute" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
