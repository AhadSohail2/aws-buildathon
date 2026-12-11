import { Card, PageHeader } from "@crackastore/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { DemoTag, Rs, Section, Status } from "@/components/bits";
import { FormField, FormSelect } from "@/components/fields";
import { PageFallback } from "@/components/page-fallback";
import { SupplierFields } from "@/components/supplier-form";
import { dashboardCtx, when } from "@/lib/dashboard";
import { SupplyError } from "@/lib/supply/context";
import { listProducts } from "@/lib/supply/products";
import { getSupplier } from "@/lib/supply/suppliers";
import { deleteSupplierAction, linkProductAction, unlinkProductAction, updateSupplierAction } from "@/app/supply-actions";

export const metadata = { title: "Supplier" };

export default function SupplierPage(props: PageProps<"/supply/suppliers/[id]">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <SupplierDetail {...props} />
    </Suspense>
  );
}

async function SupplierDetail({ params }: PageProps<"/supply/suppliers/[id]">) {
  const { id } = await params;
  const ctx = await dashboardCtx(`/supply/suppliers/${id}`);
  const [s, products] = await Promise.all([
    getSupplier(ctx, id).catch((e) => {
      if (e instanceof SupplyError && e.status === 404) notFound();
      throw e;
    }),
    listProducts(ctx),
  ]);
  const unlinked = products.filter((p) => !s.products.some((l) => l.productId === p.id));

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href="/supply/suppliers" className="underline-offset-2 hover:underline">
            Suppliers
          </Link>
        }
        title={s.name}
      >
        <span className="font-mono text-sm">{s.phone}</span>
        <span className="text-sm text-mute">{s.city}</span>
        {s.isDemo ? <DemoTag /> : null}
      </PageHeader>

      <div className="grid gap-x-8 lg:grid-cols-2">
        <Section title="Details">
          <Card>
            <ActionForm action={updateSupplierAction} className="grid gap-4 sm:grid-cols-2">
              <input type="hidden" name="id" value={s.id} />
              <SupplierFields s={s} />
              <div className="sm:col-span-2">
                <SubmitButton>Save</SubmitButton>
              </div>
            </ActionForm>
          </Card>
        </Section>

        <Section title="Products they supply">
          <Card>
            {s.products.length === 0 ? <p className="text-sm text-mute">None linked yet.</p> : null}
            <ul className="divide-y divide-line">
              {s.products.map((l) => (
                <li key={l.productId} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <span>
                    {l.product.name}
                    {l.product.variant ? `, ${l.product.variant}` : ""}
                    <span className="block text-xs text-mute">
                      Last price <Rs paisa={l.lastPrice} /> · min order {l.minOrderQty ?? "—"} · {l.leadTimeDays ?? "—"} days
                    </span>
                  </span>
                  <ActionForm action={unlinkProductAction}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="productId" value={l.productId} />
                    <SubmitButton size="sm" variant="secondary">
                      Remove
                    </SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
            {unlinked.length ? (
              <ActionForm action={linkProductAction} resetOnSuccess className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
                <input type="hidden" name="id" value={s.id} />
                <FormSelect
                  name="productId"
                  label="Product"
                  className="sm:col-span-2"
                  options={unlinked.map((p) => ({ value: p.id, label: `${p.name}${p.variant ? `, ${p.variant}` : ""}` }))}
                />
                <FormField name="lastPrice" label="Last price / pc" prefix="Rs" type="number" step="any" min={0} />
                <FormField name="minOrderQty" label="Min order" type="number" min={1} />
                <FormField name="leadTimeDays" label="Lead time (days)" type="number" min={0} />
                <div className="self-end">
                  <SubmitButton size="sm">Link product</SubmitButton>
                </div>
              </ActionForm>
            ) : null}
          </Card>

          <Section title="Recent quotes" className="mt-6">
            {s.quotes.length === 0 ? (
              <p className="text-sm text-mute">No quotes yet.</p>
            ) : (
              <ul className="divide-y divide-line rounded-card border border-line bg-card text-sm">
                {s.quotes.map((q) => (
                  <li key={q.id} className="flex flex-wrap justify-between gap-2 px-4 py-2.5">
                    <span>
                      RFQ-{q.rfq.number} · <Rs paisa={q.unitPrice} /> {q.isFinalOffer ? "(final)" : ""}
                    </span>
                    <span className="flex items-center gap-2 text-mute">
                      {when(q.createdAt)} <Status status={q.status} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </Section>
      </div>

      <Section title="Remove supplier">
        <ActionForm action={deleteSupplierAction} confirm={`Delete ${s.name}? This can't be undone.`}>
          <input type="hidden" name="id" value={s.id} />
          <p className="mb-3 text-sm text-mute">Suppliers with purchase orders can&apos;t be deleted.</p>
          <SubmitButton variant="danger" size="sm">
            Delete supplier
          </SubmitButton>
        </ActionForm>
      </Section>
    </>
  );
}
