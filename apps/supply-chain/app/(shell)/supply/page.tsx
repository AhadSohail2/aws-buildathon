import { ButtonLink, Card, EmptyState, PageHeader, StatCard } from "@crackastore/ui";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { DemoTag, Rs, Section, Status } from "@/components/bits";
import { PageFallback } from "@/components/page-fallback";
import { dashboardCtx, when } from "@/lib/dashboard";
import { db } from "@/lib/supply/context";
import { getLowStockProducts } from "@/lib/supply/products";
import { listRfqs } from "@/lib/supply/rfq";
import { loadDemoAction, reportLowStockAction } from "@/app/supply-actions";

export const metadata = { title: "Overview" };

export default function OverviewPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const ctx = await dashboardCtx("/supply");
  const [low, rfqs, counts] = await Promise.all([
    getLowStockProducts(ctx),
    listRfqs(ctx),
    db(ctx, async (tx) => ({
      suppliers: await tx.supplier.count(),
      approvals: await tx.supplyApproval.count({ where: { status: "pending" } }),
      inTransit: await tx.purchaseOrder.count({ where: { status: { in: ["sent", "confirmed_by_supplier", "shipped"] } } }),
    })),
  ]);
  const open = rfqs.filter((r) => ["awaiting_approval", "sent", "collecting", "negotiating", "ready_for_decision"].includes(r.status));

  return (
    <>
      <PageHeader
        eyebrow={ctx.storeName}
        title="Supply chain"
        actions={<ButtonLink href="/supply/rfqs/new">New RFQ</ButtonLink>}
      />

      {counts.suppliers === 0 ? (
        <Card className="mt-6" variant="highlight">
          <h2 className="font-display text-xl font-semibold">Start with your suppliers</h2>
          <p className="mt-1 text-sm">
            Add the people you buy from (name, WhatsApp number, city, what they supply), or load demo data to try the whole flow.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <ButtonLink href="/supply/suppliers" variant="secondary">
              Add suppliers
            </ButtonLink>
            <ActionForm action={loadDemoAction}>
              <SubmitButton variant="gold">Load demo data</SubmitButton>
            </ActionForm>
          </div>
        </Card>
      ) : null}

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Low on stock" value={low.length} variant={low.length ? "danger" : "default"} />
        <StatCard label="Waiting for you" value={counts.approvals} sub={<Link href="/supply/approvals" className="underline">Approvals</Link>} />
        <StatCard label="Open RFQs" value={open.length} />
        <StatCard label="Orders on the way" value={counts.inTransit} />
      </div>

      <Section title="Low on stock">
        {low.length === 0 ? (
          <EmptyState title="Nothing is low">Products at or below their alert level show up here.</EmptyState>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {low.map((p) => (
              <li key={p.id}>
                <Card className="flex h-full flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">
                        {p.name}
                        {p.variant ? `, ${p.variant}` : ""} {p.isDemo ? <DemoTag /> : null}
                      </p>
                      <p className="text-sm text-mute">
                        {p.stock} left · alert at {p.lowStockAt} · {p.suppliers.length} supplier(s)
                      </p>
                    </div>
                    <p className="text-end text-sm">
                      <span className="text-mute">Target </span>
                      <Rs paisa={p.targetPrice} />
                      <br />
                      <span className="text-mute">Max </span>
                      <Rs paisa={p.maxPrice} />
                    </p>
                  </div>
                  <div className="mt-auto flex flex-wrap gap-2">
                    <ActionForm action={reportLowStockAction}>
                      <input type="hidden" name="id" value={p.id} />
                      <SubmitButton size="sm">Draft RFQ</SubmitButton>
                    </ActionForm>
                    <ButtonLink href={`/supply/rfqs/new?product=${p.id}`} size="sm" variant="secondary">
                      Customise
                    </ButtonLink>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Recent RFQs" actions={<Link href="/supply/rfqs" className="text-sm underline">All RFQs</Link>}>
        {rfqs.length === 0 ? (
          <EmptyState title="No RFQs yet">Draft one for a low-stock product, or start a new RFQ.</EmptyState>
        ) : (
          <ul className="divide-y divide-line rounded-card border border-line bg-card">
            {rfqs.slice(0, 6).map((r) => (
              <li key={r.id}>
                <Link href={`/supply/rfqs/${r.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-paper/60">
                  <span>
                    <span className="font-mono text-sm">RFQ-{r.number}</span> · {r.product.name}
                    {r.variant ? `, ${r.variant}` : ""} · {r.quantity} pcs {r.isDemo ? <DemoTag /> : null}
                  </span>
                  <span className="flex items-center gap-3 text-sm text-mute">
                    {r._count.quotes} quote(s) · {when(r.createdAt)} <Status status={r.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
