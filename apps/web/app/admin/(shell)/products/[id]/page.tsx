import { Card, CardTitle, Pill, cx } from "@crackastore/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getAdminContext, storeUrl } from "@/lib/data/tenant";
import type { InventoryEvent, ProductOrder } from "@/lib/data/types";
import { formatWhen } from "@/lib/format";
import { STAGE_META, stageOf } from "@/lib/orders/status";
import { ProductForm } from "../product-form";
import { ProductHeaderMenu, REASON_LABELS, StockPanel } from "./product-panels";

export const metadata: Metadata = { title: "Edit product" };

export default function EditProductPage({ params, searchParams }: PageProps<"/admin/products/[id]">) {
  return (
    <Suspense fallback={<div aria-busy className="h-96 animate-pulse rounded-card bg-sand" />}>
      <Edit params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Edit({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { tenant, repo } = await getAdminContext();
  const product = await repo.getProduct(id);
  if (!product) notFound();
  const [history, orders] = await Promise.all([repo.listInventoryEvents(id, 15), repo.listProductOrders(id, 8)]);
  const now = repo.now();
  const notice = sp.saved ? "Saved." : sp.duplicated ? "Copied as a draft with no stock. Change the name and SKU, then save." : undefined;

  return (
    <ProductForm
      key={product.updatedAt}
      product={product}
      storeHost={tenant.host}
      notice={notice}
      headerMenu={<ProductHeaderMenu id={product.id} status={product.status} storeUrl={storeUrl(tenant, `/products/${product.slug}`)} />}
      inventory={<StockPanel id={product.id} stock={product.stock} lowStockAt={product.lowStockAt} />}
      aside={
        <>
          <RecentOrders orders={orders} now={now} />
          <History events={history} now={now} />
        </>
      }
    />
  );
}

function RecentOrders({ orders, now }: { orders: ProductOrder[]; now: string }) {
  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>Recent orders</CardTitle>
      {orders.length ? (
        <ul className="flex flex-col">
          {orders.map((o) => {
            const meta = STAGE_META[stageOf(o)];
            return (
              <li key={`${o.number}-${o.variant}`} className="border-t border-line first:border-t-0">
                <Link href={`/admin/orders/${o.number}`} className="flex items-center gap-3 py-2.5 hover:bg-paper/60">
                  <span className="font-mono text-sm font-medium">#{o.number}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{o.customer}</span>
                    <span className="block truncate text-xs text-mute">
                      {o.qty} × {o.variant} · {formatWhen(o.placedAt, now)}
                    </span>
                  </span>
                  <Pill tone={meta.tone}>{meta.label}</Pill>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-mute">No orders yet.</p>
      )}
    </Card>
  );
}

function History({ events, now }: { events: InventoryEvent[]; now: string }) {
  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>Stock history</CardTitle>
      {events.length ? (
        <ul className="flex flex-col">
          {events.map((e) => (
            <li key={e.id} className="flex items-start gap-3 border-t border-line py-2.5 first:border-t-0">
              <span className={cx("w-12 shrink-0 font-mono text-sm font-semibold", e.delta > 0 ? "text-green" : "text-red")}>
                {e.delta > 0 ? `+${e.delta}` : e.delta}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm">
                  {REASON_LABELS[e.reason]}
                  {e.orderNumber ? (
                    <>
                      {" · "}
                      <Link href={`/admin/orders/${e.orderNumber}`} className="font-mono hover:underline">
                        #{e.orderNumber}
                      </Link>
                    </>
                  ) : null}
                </span>
                <span className="block truncate text-xs text-mute">
                  {[formatWhen(e.at, now), e.actor, e.note].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="font-mono text-xs text-mute">→ {e.stockAfter}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-mute">Changes to stock appear here: sales, cancellations, deliveries in and corrections.</p>
      )}
    </Card>
  );
}
