import { ButtonLink, Card, Checkbox, EmptyState, PageHeader } from "@crackastore/ui";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { FormField, FormSelect } from "@/components/fields";
import { PageFallback } from "@/components/page-fallback";
import { dashboardCtx } from "@/lib/dashboard";
import { toRupees } from "@/lib/supply/money";
import { listProducts } from "@/lib/supply/products";
import { listSuppliers } from "@/lib/supply/suppliers";
import { createRfqAction } from "@/app/supply-actions";

export const metadata = { title: "New RFQ" };

/** Default "needed by": a week from today (YYYY-MM-DD). */
function weekFromNow() {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  return d.toISOString().slice(0, 10);
}

export default function NewRfqPage(props: PageProps<"/supply/rfqs/new">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <NewRfq {...props} />
    </Suspense>
  );
}

async function NewRfq({ searchParams }: PageProps<"/supply/rfqs/new">) {
  const ctx = await dashboardCtx("/supply/rfqs/new");
  const sp = await searchParams;
  const [products, suppliers] = await Promise.all([listProducts(ctx), listSuppliers(ctx)]);
  const product = products.find((p) => p.id === sp.product) ?? products.find((p) => p.stock <= p.lowStockAt) ?? products[0];

  if (products.length === 0 || suppliers.length === 0) {
    return (
      <>
        <PageHeader eyebrow="Request quotes" title="New RFQ" />
        <EmptyState
          className="mt-6"
          title={products.length === 0 ? "Add a product first" : "Add a supplier first"}
          action={
            <ButtonLink href={products.length === 0 ? "/supply/products" : "/supply/suppliers"} variant="secondary">
              {products.length === 0 ? "Products" : "Suppliers"}
            </ButtonLink>
          }
        >
          An RFQ asks your suppliers for a price on one product.
        </EmptyState>
      </>
    );
  }

  const linked = new Set(product?.suppliers.map((s) => s.supplierId) ?? []);
  const neededBy = weekFromNow();
  const suggestedQty = product ? (product.reorderQty ?? Math.max(product.lowStockAt * 3 - product.stock, 1)) : 100;

  return (
    <>
      <PageHeader eyebrow="Request quotes" title="New RFQ" />
      <p className="mt-3 max-w-2xl text-sm text-mute">
        This saves a draft and asks you (the owner) to approve it. Suppliers get the request on WhatsApp, in their own language, after
        that. The agent never offers more than your max price and never accepts a deal on its own.
      </p>
      <Card className="mt-6 max-w-3xl">
        <ActionForm action={createRfqAction} className="grid gap-4 sm:grid-cols-2">
          <FormSelect
            name="productId"
            label="Product"
            className="sm:col-span-2"
            defaultValue={product?.id}
            options={products.map((p) => ({
              value: p.id,
              label: `${p.name}${p.variant ? `, ${p.variant}` : ""} (${p.stock} in stock)`,
            }))}
          />
          <FormField name="quantity" label="Quantity (pieces)" type="number" min={1} required defaultValue={suggestedQty} />
          <FormField name="neededBy" label="Needed by" type="date" required defaultValue={neededBy} />
          <FormField
            name="targetPrice"
            label="Target price per piece"
            prefix="Rs"
            type="number"
            min={1}
            step="any"
            required
            defaultValue={product?.targetPrice != null ? toRupees(product.targetPrice) : undefined}
            hint="What you hope to pay. The first counter-offer aims here."
          />
          <FormField
            name="maxPrice"
            label="Max price per piece"
            prefix="Rs"
            type="number"
            min={1}
            step="any"
            required
            defaultValue={product?.maxPrice != null ? toRupees(product.maxPrice) : undefined}
            hint="The agent never offers more than this."
          />
          <FormSelect
            name="maxRounds"
            label="Counter-offers per supplier"
            defaultValue="2"
            options={[0, 1, 2, 3].map((n) => ({ value: String(n), label: n === 0 ? "None" : String(n) }))}
          />
          <fieldset className="sm:col-span-2">
            <legend className="mb-2 text-sm font-semibold">Suppliers</legend>
            <p className="mb-2 text-xs text-mute">Suppliers already linked to this product are ticked. Untick all to ask every supplier.</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {suppliers.map((s) => (
                <li key={s.id}>
                  <Checkbox name="supplierIds" value={s.id} defaultChecked={linked.has(s.id)} label={`${s.name} · ${s.city}`} />
                </li>
              ))}
            </ul>
          </fieldset>
          <div className="sm:col-span-2">
            <SubmitButton>Save draft and ask for approval</SubmitButton>
          </div>
        </ActionForm>
      </Card>
    </>
  );
}
