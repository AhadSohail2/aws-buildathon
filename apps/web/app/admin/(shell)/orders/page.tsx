import { ButtonLink, Card, EmptyState, PageHeader, Pagination } from "@crackastore/ui";
import type { Metadata } from "next";
import { AutoRefresh } from "@/components/admin/auto-refresh";
import { getAdminContext, storeUrl } from "@/lib/data/tenant";
import { formatWhen, orderTotal } from "@/lib/format";
import { ORDERS_PER_PAGE, hasFilters, ordersHref, parseOrdersQuery } from "@/lib/orders/query";
import { ORDER_VIEWS, stageOf } from "@/lib/orders/status";
import { OrdersFilters } from "./orders-filters";
import { OrdersTable, type OrderRow } from "./orders-table";

export const metadata: Metadata = { title: "Orders" };

export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  const query = parseOrdersQuery(await searchParams);
  const { tenant, repo } = await getAdminContext();
  const page = query.page ?? 1;
  const { view, ...rest } = query;
  const [orders, counts, labels] = await Promise.all([
    repo.listOrders(query, { take: ORDERS_PER_PAGE, skip: (page - 1) * ORDERS_PER_PAGE }),
    repo.countOrderViews(rest),
    repo.listOrderLabels(),
  ]);
  const now = repo.now();
  const total = counts[view ?? "all"];
  const pages = Math.max(1, Math.ceil(total / ORDERS_PER_PAGE));
  const viewLabel = ORDER_VIEWS.find((v) => v.id === (view ?? "all"))!.label;

  const rows: OrderRow[] = orders.map((o) => ({
    id: o.id,
    number: o.number,
    customer: o.customer.name,
    city: o.customer.city,
    phone: o.customer.phone,
    address: o.customer.address,
    placed: formatWhen(o.placedAt, now),
    placedAt: o.placedAt,
    courier: o.courier,
    stage: stageOf(o),
    total: orderTotal(o),
    labels: o.labels,
    trackingNo: o.trackingNo,
    trackingUrl: storeUrl(tenant, `/orders/${o.id}`),
    needsAttention: o.confirmation?.needsAttention,
  }));

  return (
    <div className="flex flex-col gap-6">
      <AutoRefresh />
      <PageHeader eyebrow={`Orders · ${counts.all} total`} title="Orders" />
      <OrdersFilters key={ordersHref(query)} query={query} counts={counts} labels={labels} />
      <Card>
        {rows.length ? (
          <OrdersTable rows={rows} labels={labels} />
        ) : (
          <EmptyState
            title="No orders here"
            action={hasFilters(query) ? <ButtonLink href={ordersHref({ view })} variant="secondary">Clear filters</ButtonLink> : undefined}
          >
            {hasFilters(query) ? "Nothing matches these filters." : `No orders are “${viewLabel}” right now.`}
          </EmptyState>
        )}
        <Pagination
          className="mt-4"
          page={page}
          perPage={ORDERS_PER_PAGE}
          total={total}
          prevHref={page > 1 ? ordersHref(query, { page: page - 1 }) : undefined}
          nextHref={page < pages ? ordersHref(query, { page: page + 1 }) : undefined}
        />
      </Card>
    </div>
  );
}
