import {
  Card,
  CardTitle,
  CourierChip,
  DataCell,
  DataHeader,
  DataRow,
  DataRowGroup,
  DataTable,
  Money,
  PageHeader,
  Pagination,
  Pill,
  StatCard,
  col,
  columns,
} from "@crackastore/ui";
import { ArrowLeft, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminContext } from "@/lib/data/tenant";
import { RISK_META } from "@/lib/customers/query";
import { formatDateTime, formatShortDate, formatWhen, orderTotal } from "@/lib/format";
import { STAGE_META, stageOf } from "@/lib/orders/status";
import { normalisePkMobile } from "@/lib/phone";
import { CustomerActions, CustomerNote } from "./customer-client";

export const metadata: Metadata = { title: "Customer" };

const PER_PAGE = 20;
const cols = columns(col.fixed(64), col.fixed(132), col.fill(), col.fixed(112), col.fixed(164), col.fixed(96));

export default async function CustomerPage({ params, searchParams }: PageProps<"/admin/customers/[key]">) {
  const [{ key }, sp] = await Promise.all([params, searchParams]);
  const phone = normalisePkMobile(String(key));
  if (!phone) notFound();
  const pageParam = Number(Array.isArray(sp.page) ? sp.page[0] : sp.page);
  const page = Number.isInteger(pageParam) && pageParam > 1 ? pageParam : 1;

  const { repo } = await getAdminContext();
  const [customer, orders, counts] = await Promise.all([
    repo.getCustomer(phone),
    repo.listOrders({ q: phone }, { take: PER_PAGE, skip: (page - 1) * PER_PAGE }),
    repo.countOrderViews({ q: phone }),
  ]);
  if (!customer) notFound();
  const now = repo.now();
  const pages = Math.max(1, Math.ceil(counts.all / PER_PAGE));
  const risk = RISK_META[customer.risk];
  const here = `/admin/customers/${String(key)}`;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/customers" className="inline-flex items-center gap-1.5 self-start text-sm text-mute hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Customers
      </Link>
      <PageHeader
        eyebrow={`Customer · ${customer.phone}`}
        title={customer.name}
        actions={<CustomerActions phone={customer.phone} name={customer.name} blocked={Boolean(customer.blocked)} />}
      >
        {customer.blocked ? <Pill tone="ink">Blocked</Pill> : <Pill tone={risk.tone}>{risk.label}</Pill>}
        {customer.firstOrderAt ? <Pill tone="neutral">Customer since {formatShortDate(customer.firstOrderAt)}</Pill> : null}
      </PageHeader>

      {customer.blocked ? (
        <p role="status" className="rounded-row bg-red-wash px-4 py-3 text-sm text-red">
          Blocked{customer.blockedBy ? ` by ${customer.blockedBy}` : ""}
          {customer.blockedAt ? ` on ${formatShortDate(customer.blockedAt)}` : ""}
          {customer.blockReason ? `: “${customer.blockReason}”` : ""}. Checkout refuses orders from this number.
        </p>
      ) : null}

      <section aria-label="Totals" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard variant="hero" label="Spent" value={<Money amount={customer.spent} variant="inherit" />} sub="across orders not cancelled" />
        <StatCard label="Orders" value={customer.orders} sub={customer.orders ? `last ${formatWhen(customer.lastOrderAt, now).toLowerCase()}` : "none yet"} />
        <StatCard label="Delivered" value={customer.delivered} sub="paid on the doorstep" />
        <StatCard
          variant={customer.returned + customer.failed > 0 ? "danger" : "default"}
          label="Returned or refused"
          value={customer.returned + customer.failed}
          sub={`${customer.returned} returned · ${customer.failed} failed attempts`}
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_23.75rem]">
        <Card>
          <CardTitle>Orders</CardTitle>
          <div className="mt-4 overflow-x-auto">
            <DataTable label={`Orders from ${customer.name}`} columns={cols} className="min-w-210">
              <DataHeader>
                <DataCell header>Order</DataCell>
                <DataCell header>Placed</DataCell>
                <DataCell header>Items</DataCell>
                <DataCell header>Courier</DataCell>
                <DataCell header>Status</DataCell>
                <DataCell header align="end">COD</DataCell>
              </DataHeader>
              <DataRowGroup>
                {orders.map((o) => {
                  const meta = STAGE_META[stageOf(o)];
                  return (
                    <DataRow key={o.id} divided>
                      <DataCell mono>
                        <Link href={`/admin/orders/${o.number}`} className="font-medium hover:underline">
                          #{o.number}
                        </Link>
                      </DataCell>
                      <DataCell muted className="text-xs">
                        {formatWhen(o.placedAt, now)}
                      </DataCell>
                      <DataCell className="truncate text-sm">
                        <Link href={`/admin/orders/${o.number}`} className="hover:underline">
                          {o.lines.map((l) => `${l.qty} × ${l.name}`).join(", ")}
                        </Link>
                      </DataCell>
                      <DataCell>{o.courier ? <CourierChip courier={o.courier} /> : <span className="text-xs text-mute">—</span>}</DataCell>
                      <DataCell>
                        <Pill tone={meta.tone}>{meta.label}</Pill>
                      </DataCell>
                      <DataCell align="end">
                        <Money amount={orderTotal(o)} />
                      </DataCell>
                    </DataRow>
                  );
                })}
              </DataRowGroup>
            </DataTable>
            {orders.length === 0 ? <p className="py-8 text-center text-sm text-mute">No orders yet.</p> : null}
          </div>
          <Pagination
            className="mt-4"
            page={page}
            perPage={PER_PAGE}
            total={counts.all}
            prevHref={page > 1 ? `${here}?page=${page - 1}` : undefined}
            nextHref={page < pages ? `${here}?page=${page + 1}` : undefined}
          />
        </Card>

        <div className="flex flex-col gap-5">
          <Card>
            <CardTitle>Addresses</CardTitle>
            {customer.addresses.length ? (
              <ul className="mt-3 flex flex-col">
                {customer.addresses.map((a) => (
                  <li key={`${a.address}|${a.city}`} className="flex items-start gap-2 border-t border-line py-3 text-sm first:border-t-0">
                    <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 stroke-[1.75] text-mute" />
                    <span className="min-w-0 flex-1">
                      <span className="block whitespace-pre-line">{a.address || "No street address"}</span>
                      <span className="block text-xs text-mute">
                        {a.city} · last used {formatDateTime(a.lastUsed)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-mute">No addresses yet.</p>
            )}
          </Card>
          <Card>
            <CardTitle>Note</CardTitle>
            <p className="mt-1 text-xs text-mute">Only your team sees this.</p>
            <div className="mt-3">
              <CustomerNote key={customer.note ?? ""} phone={customer.phone} note={customer.note ?? ""} />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
