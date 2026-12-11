import { Card, Checkbox, EmptyState, PageHeader, Pill } from "@crackastore/ui";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { DemoTag, Rs, Section, TableScroll } from "@/components/bits";
import { FormField } from "@/components/fields";
import { PageFallback } from "@/components/page-fallback";
import { dashboardCtx } from "@/lib/dashboard";
import { toRupees } from "@/lib/supply/money";
import { listImportableStoreProducts, listProducts, readSettings } from "@/lib/supply/products";
import { addProductAction, importStoreProductsAction, reportLowStockAction, updateProductAction } from "@/app/supply-actions";

export const metadata = { title: "Products" };

export default function ProductsPage(props: PageProps<"/supply/products">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <Products {...props} />
    </Suspense>
  );
}

type P = Awaited<ReturnType<typeof listProducts>>[number];

function ProductFields({ p }: { p?: P }) {
  return (
    <>
      <FormField name="name" label="Product" required defaultValue={p?.name} placeholder="Blue lawn kameez" />
      <FormField name="variant" label="Variant" defaultValue={p?.variant} placeholder="medium" />
      <FormField name="stock" label="In stock" type="number" min={0} defaultValue={p?.stock ?? 0} disabled={p?.storeProductId != null} />
      <FormField name="lowStockAt" label="Alert at" type="number" min={0} defaultValue={p?.lowStockAt ?? 10} disabled={p?.storeProductId != null} />
      <FormField name="reorderQty" label="Reorder quantity" type="number" min={1} defaultValue={p?.reorderQty ?? undefined} />
      <FormField name="sku" label="SKU" defaultValue={p?.sku ?? undefined} />
      <FormField
        name="targetPrice"
        label="Target price / pc"
        prefix="Rs"
        type="number"
        step="any"
        min={0}
        defaultValue={p?.targetPrice != null ? toRupees(p.targetPrice) : undefined}
      />
      <FormField
        name="maxPrice"
        label="Max price / pc"
        prefix="Rs"
        type="number"
        step="any"
        min={0}
        defaultValue={p?.maxPrice != null ? toRupees(p.maxPrice) : undefined}
      />
    </>
  );
}

async function Products({ searchParams }: PageProps<"/supply/products">) {
  const ctx = await dashboardCtx("/supply/products");
  const sp = await searchParams;
  const [products, settings, importable] = await Promise.all([listProducts(ctx), readSettings(ctx), listImportableStoreProducts(ctx)]);
  const editing = products.find((p) => p.id === sp.edit);

  return (
    <>
      <PageHeader eyebrow="What you restock" title="Products">
        <Pill tone={settings.storeIntegration ? "green" : "neutral"}>
          {settings.storeIntegration ? "Linked to your Store" : "Standalone (no Store needed)"}
        </Pill>
      </PageHeader>
      <p className="mt-3 max-w-2xl text-sm text-mute">
        Stock and alert levels decide when an RFQ is drafted. Target and max prices guide negotiation; the agent never offers above max.
        {settings.storeIntegration ? " Products linked to your Store take their stock from it." : ""}
      </p>

      <div className="mt-6">
        {products.length === 0 ? (
          <EmptyState title="No products yet">Add the products you buy from suppliers.</EmptyState>
        ) : (
          <TableScroll minWidth={820}>
            <table className="w-full text-sm">
              <thead className="text-2xs font-semibold tracking-label text-mute uppercase">
                <tr>
                  <th className="px-3 py-2 text-start">Product</th>
                  <th className="px-3 py-2 text-end">Stock</th>
                  <th className="px-3 py-2 text-end">Alert at</th>
                  <th className="px-3 py-2 text-end">Target / Max</th>
                  <th className="px-3 py-2 text-start">Suppliers</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-card">
                {products.map((p) => {
                  const low = p.stock <= p.lowStockAt;
                  return (
                    <tr key={p.id} className={low ? "bg-red-wash" : undefined}>
                      <td className="px-3 py-3">
                        <span className="font-semibold">
                          {p.name}
                          {p.variant ? `, ${p.variant}` : ""}
                        </span>{" "}
                        {p.isDemo ? <DemoTag /> : null}
                        {p.storeProductId ? <div className="text-xs text-mute">From your Store</div> : null}
                      </td>
                      <td className={`px-3 py-3 text-end font-mono ${low ? "font-semibold text-red" : ""}`}>{p.stock}</td>
                      <td className="px-3 py-3 text-end font-mono">{p.lowStockAt}</td>
                      <td className="px-3 py-3 text-end">
                        <Rs paisa={p.targetPrice} /> / <Rs paisa={p.maxPrice} />
                      </td>
                      <td className="px-3 py-3 text-mute">{p.suppliers.map((s) => s.supplier.name).join(", ") || "—"}</td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-2">
                          {low ? (
                            <ActionForm action={reportLowStockAction}>
                              <input type="hidden" name="id" value={p.id} />
                              <SubmitButton size="sm">Draft RFQ</SubmitButton>
                            </ActionForm>
                          ) : null}
                          <Link href={`/supply/products?edit=${p.id}#edit`} className="inline-flex h-8 items-center rounded-pill px-3 text-sm ring-1 ring-line">
                            Edit
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        )}
      </div>

      <div className="grid gap-x-8 lg:grid-cols-2">
        <Section title={editing ? `Edit ${editing.name}` : "Add a product"} className="scroll-mt-6">
          <Card id="edit">
            <ActionForm
              key={editing?.id ?? "new"}
              action={editing ? updateProductAction : addProductAction}
              resetOnSuccess={!editing}
              className="grid gap-4 sm:grid-cols-2"
            >
              {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
              <ProductFields p={editing} />
              <div className="flex gap-3 sm:col-span-2">
                <SubmitButton>{editing ? "Save" : "Add product"}</SubmitButton>
                {editing ? (
                  <Link href="/supply/products" className="inline-flex items-center text-sm underline">
                    Cancel
                  </Link>
                ) : null}
              </div>
            </ActionForm>
          </Card>
        </Section>

        {settings.storeIntegration ? (
          <Section title="Add from your Store">
            <Card>
              {importable.length === 0 ? (
                <p className="text-sm text-mute">Every Store product is already here.</p>
              ) : (
                <ActionForm action={importStoreProductsAction} className="grid gap-3">
                  <ul className="grid max-h-80 gap-2 overflow-y-auto">
                    {importable.map((p) => (
                      <li key={p.id}>
                        <Checkbox name="storeProductId" value={p.id} label={`${p.name} · ${p.stock} in stock`} />
                      </li>
                    ))}
                  </ul>
                  <div>
                    <SubmitButton variant="secondary">Add selected</SubmitButton>
                  </div>
                </ActionForm>
              )}
            </Card>
          </Section>
        ) : null}
      </div>
    </>
  );
}
