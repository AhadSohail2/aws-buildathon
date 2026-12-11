import { ButtonLink, EmptyState, FilterTabs, PageHeader } from "@crackastore/ui";
import Link from "next/link";
import { Suspense } from "react";
import { DemoTag, Rs, Status, TableScroll } from "@/components/bits";
import { PageFallback } from "@/components/page-fallback";
import { dashboardCtx, day, statusLabel, when } from "@/lib/dashboard";
import { listRfqs } from "@/lib/supply/rfq";
import { RFQ_STATUSES } from "@/lib/supply/schemas";

export const metadata = { title: "RFQs" };

export default function RfqsPage(props: PageProps<"/supply/rfqs">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <Rfqs {...props} />
    </Suspense>
  );
}

async function Rfqs({ searchParams }: PageProps<"/supply/rfqs">) {
  const ctx = await dashboardCtx("/supply/rfqs");
  const sp = await searchParams;
  const status = RFQ_STATUSES.find((s) => s === sp.status);
  const all = await listRfqs(ctx);
  const rfqs = status ? all.filter((r) => r.status === status) : all;
  const tabs = [
    { href: "/supply/rfqs", label: "All", count: all.length, active: !status },
    ...RFQ_STATUSES.filter((s) => all.some((r) => r.status === s)).map((s) => ({
      href: `/supply/rfqs?status=${s}`,
      label: statusLabel(s),
      count: all.filter((r) => r.status === s).length,
      active: status === s,
    })),
  ];

  return (
    <>
      <PageHeader eyebrow="Requests for quotes" title="RFQs" actions={<ButtonLink href="/supply/rfqs/new">New RFQ</ButtonLink>} />
      <FilterTabs label="Filter by status" tabs={tabs} className="mt-6" />
      <div className="mt-4">
        {rfqs.length === 0 ? (
          <EmptyState title="No RFQs here" action={<ButtonLink href="/supply/rfqs/new" variant="secondary">New RFQ</ButtonLink>}>
            An RFQ asks your suppliers for a price on WhatsApp, after you approve it.
          </EmptyState>
        ) : (
          <TableScroll>
            <table className="w-full text-sm">
              <thead className="text-start text-2xs font-semibold tracking-label text-mute uppercase">
                <tr>
                  <th className="px-3 py-2 text-start">RFQ</th>
                  <th className="px-3 py-2 text-start">Product</th>
                  <th className="px-3 py-2 text-end">Qty</th>
                  <th className="px-3 py-2 text-end">Max / pc</th>
                  <th className="px-3 py-2 text-start">Suppliers</th>
                  <th className="px-3 py-2 text-start">Needed by</th>
                  <th className="px-3 py-2 text-start">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-card">
                {rfqs.map((r) => {
                  const replied = r.suppliers.filter((s) => !["pending", "requested"].includes(s.status)).length;
                  return (
                    <tr key={r.id} className="hover:bg-paper/60">
                      <td className="px-3 py-3">
                        <Link href={`/supply/rfqs/${r.id}`} className="font-mono font-semibold underline-offset-2 hover:underline">
                          RFQ-{r.number}
                        </Link>
                        <div className="text-xs text-mute">{when(r.createdAt)}</div>
                      </td>
                      <td className="px-3 py-3">
                        {r.product.name}
                        {r.variant ? `, ${r.variant}` : ""} {r.isDemo ? <DemoTag /> : null}
                      </td>
                      <td className="px-3 py-3 text-end font-mono">{r.quantity}</td>
                      <td className="px-3 py-3 text-end">
                        <Rs paisa={r.maxPrice} />
                      </td>
                      <td className="px-3 py-3 text-mute">
                        {replied}/{r.suppliers.length} replied · {r._count.quotes} quote(s)
                      </td>
                      <td className="px-3 py-3">{day(r.neededBy)}</td>
                      <td className="px-3 py-3">
                        <Status status={r.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        )}
      </div>
    </>
  );
}
