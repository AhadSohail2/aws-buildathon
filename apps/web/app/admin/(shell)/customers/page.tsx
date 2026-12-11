import { ButtonLink, Card, EmptyState, FilterTabs, PageHeader, Pagination } from "@crackastore/ui";
import type { Metadata } from "next";
import { getAdminContext } from "@/lib/data/tenant";
import { CUSTOMERS_PER_PAGE, CUSTOMER_VIEWS, customersHref, parseCustomersQuery } from "@/lib/customers/query";
import { formatWhen } from "@/lib/format";
import { CustomersFilters, CustomersTable, type CustomerRow } from "./customers-table";

export const metadata: Metadata = { title: "Customers" };

/** Customers grouped by phone, with COD delivery history and return risk. */
export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const query = parseCustomersQuery(await searchParams);
  const { repo } = await getAdminContext();
  const [customers, counts] = await Promise.all([
    repo.listCustomers({ view: query.view, q: query.q, sort: query.sort }, { take: CUSTOMERS_PER_PAGE, skip: (query.page - 1) * CUSTOMERS_PER_PAGE }),
    repo.countCustomerViews({ q: query.q }),
  ]);
  const now = repo.now();
  const total = counts[query.view];
  const pages = Math.max(1, Math.ceil(total / CUSTOMERS_PER_PAGE));
  const rows: CustomerRow[] = customers.map((c) => ({ ...c, lastOrderLabel: formatWhen(c.lastOrderAt, now).toLowerCase() }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={`Customers · ${counts.all.toLocaleString("en-US")}`} title="Customers" />
      <FilterTabs
        label="Customer risk"
        tabs={CUSTOMER_VIEWS.map((v) => ({ href: customersHref(query, { view: v.id }), label: v.label, count: counts[v.id], active: query.view === v.id }))}
      />
      <CustomersFilters key={customersHref(query)} query={query} />
      <Card>
        {rows.length ? (
          <CustomersTable rows={rows} />
        ) : counts.all === 0 && !query.q ? (
          <EmptyState title="No customers yet">Customers appear here after their first order.</EmptyState>
        ) : (
          <EmptyState
            title="No customers here"
            action={query.q ? <ButtonLink href={customersHref({ ...query, q: undefined })} variant="secondary">Clear search</ButtonLink> : undefined}
          >
            {query.q ? `Nobody matches “${query.q}”.` : "Try another tab."}
          </EmptyState>
        )}
        <Pagination
          className="mt-4"
          page={query.page}
          perPage={CUSTOMERS_PER_PAGE}
          total={total}
          prevHref={query.page > 1 ? customersHref(query, { page: query.page - 1 }) : undefined}
          nextHref={query.page < pages ? customersHref(query, { page: query.page + 1 }) : undefined}
        />
      </Card>
    </div>
  );
}
