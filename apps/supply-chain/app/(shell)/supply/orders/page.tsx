import { Card, EmptyState, FilterTabs, PageHeader } from "@crackastore/ui";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Rs, Status } from "@/components/bits";
import { PageFallback } from "@/components/page-fallback";
import { dashboardCtx, day, statusLabel, when } from "@/lib/dashboard";
import { listPurchaseOrders } from "@/lib/supply/purchaseOrders";
import { PO_STATUSES } from "@/lib/supply/schemas";
import { orderStatusAction } from "@/app/supply-actions";

export const metadata = { title: "Purchase orders" };

/** Next steps the owner can record for each status. */
const NEXT: Record<string, { status: string; label: string }[]> = {
  sent: [
    { status: "confirmed_by_supplier", label: "Supplier confirmed" },
    { status: "shipped", label: "Shipped" },
  ],
  confirmed_by_supplier: [
    { status: "shipped", label: "Shipped" },
    { status: "received", label: "Received" },
  ],
  shipped: [{ status: "received", label: "Received" }],
};

export default function OrdersPage(props: PageProps<"/supply/orders">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <Orders {...props} />
    </Suspense>
  );
}

async function Orders({ searchParams }: PageProps<"/supply/orders">) {
  const ctx = await dashboardCtx("/supply/orders");
  const sp = await searchParams;
  const status = PO_STATUSES.find((s) => s === sp.status);
  const all = await listPurchaseOrders(ctx);
  const orders = status ? all.filter((o) => o.status === status) : all;
  const tabs = [
    { href: "/supply/orders", label: "All", count: all.length, active: !status },
    ...PO_STATUSES.filter((s) => all.some((o) => o.status === s)).map((s) => ({
      href: `/supply/orders?status=${s}`,
      label: statusLabel(s),
      count: all.filter((o) => o.status === s).length,
      active: status === s,
    })),
  ];

  return (
    <>
      <PageHeader eyebrow="Track deliveries" title="Purchase orders" />
      <p className="mt-3 max-w-2xl text-sm text-mute">
        Orders are sent to the supplier only after you approve them. Mark an order received to add the stock (and to your Store,
        when it is linked).
      </p>
      <FilterTabs label="Filter by status" tabs={tabs} className="mt-6" />

      <div className="mt-4">
        {orders.length === 0 ? (
          <EmptyState title="No purchase orders">Choose a quote on an RFQ&apos;s compare page to prepare one.</EmptyState>
        ) : (
          <ul className="grid gap-3">
            {orders.map((o) => (
              <li key={o.id}>
                <Card className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold">PO-{o.number}</span>
                      <Status status={o.status} />
                      <Link href={`/supply/rfqs/${o.rfq.id}`} className="text-sm text-mute underline">
                        RFQ-{o.rfq.number}
                      </Link>
                    </p>
                    <p className="mt-1">
                      {o.quantity} × {o.rfq.product.name}
                      {o.rfq.variant ? `, ${o.rfq.variant}` : ""} from <strong>{o.supplier.name}</strong> ({o.supplier.city})
                    </p>
                    <p className="text-sm text-mute">
                      <Rs paisa={o.unitPrice} /> / pc + delivery <Rs paisa={o.deliveryCost} /> = <Rs paisa={o.total} className="font-semibold text-ink" /> ·
                      needed by {day(o.rfq.neededBy)}
                      {o.sentAt ? ` · sent ${when(o.sentAt)}` : ""}
                      {o.receivedAt ? ` · received ${when(o.receivedAt)}` : ""}
                      {o.stockSyncedAt ? " · Store stock updated" : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {o.status === "awaiting_approval" ? (
                      <Link href="/supply/approvals" className="text-sm underline">
                        Waiting for your approval
                      </Link>
                    ) : null}
                    {(NEXT[o.status] ?? []).map((n) => (
                      <ActionForm key={n.status} action={orderStatusAction}>
                        <input type="hidden" name="id" value={o.id} />
                        <input type="hidden" name="status" value={n.status} />
                        <SubmitButton size="sm" variant={n.status === "received" ? "gold" : "secondary"}>
                          {n.label}
                        </SubmitButton>
                      </ActionForm>
                    ))}
                    {["sent", "confirmed_by_supplier"].includes(o.status) ? (
                      <ActionForm action={orderStatusAction} confirm={`Cancel PO-${o.number}? Tell the supplier yourself.`}>
                        <input type="hidden" name="id" value={o.id} />
                        <input type="hidden" name="status" value="cancelled" />
                        <SubmitButton size="sm" variant="secondary">
                          Cancel
                        </SubmitButton>
                      </ActionForm>
                    ) : null}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
