import { Card, EmptyState, PageHeader } from "@crackastore/ui";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { DemoTag, Section, TableScroll } from "@/components/bits";
import { FormField, FormTextarea } from "@/components/fields";
import { PageFallback } from "@/components/page-fallback";
import { SupplierFields } from "@/components/supplier-form";
import { dashboardCtx, languageLabel } from "@/lib/dashboard";
import { listSuppliers } from "@/lib/supply/suppliers";
import { addSupplierAction, importSuppliersAction } from "@/app/supply-actions";

export const metadata = { title: "Suppliers" };

export default function SuppliersPage(props: PageProps<"/supply/suppliers">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <Suppliers {...props} />
    </Suspense>
  );
}

async function Suppliers({ searchParams }: PageProps<"/supply/suppliers">) {
  const ctx = await dashboardCtx("/supply/suppliers");
  const sp = await searchParams;
  const category = typeof sp.category === "string" ? sp.category : undefined;
  const city = typeof sp.city === "string" ? sp.city : undefined;
  const suppliers = await listSuppliers(ctx, { category, city });

  return (
    <>
      <PageHeader eyebrow="Who you buy from" title="Suppliers" />

      <form className="mt-6 flex flex-wrap items-end gap-3" role="search">
        <FormField name="category" label="Category" size="sm" defaultValue={category} placeholder="lawn suits" className="w-48" />
        <FormField name="city" label="City" size="sm" defaultValue={city} placeholder="Lahore" className="w-40" />
        <button type="submit" className="h-9 rounded-pill bg-ink px-4 text-sm text-paper">
          Filter
        </button>
        {category || city ? (
          <Link href="/supply/suppliers" className="text-sm underline">
            Clear
          </Link>
        ) : null}
      </form>

      <div className="mt-4">
        {suppliers.length === 0 ? (
          <EmptyState title={category || city ? "No suppliers match" : "No suppliers yet"}>Add one below, or import a CSV.</EmptyState>
        ) : (
          <TableScroll>
            <table className="w-full text-sm">
              <thead className="text-2xs font-semibold tracking-label text-mute uppercase">
                <tr>
                  <th className="px-3 py-2 text-start">Name</th>
                  <th className="px-3 py-2 text-start">WhatsApp</th>
                  <th className="px-3 py-2 text-start">City</th>
                  <th className="px-3 py-2 text-start">Supplies</th>
                  <th className="px-3 py-2 text-start">Language</th>
                  <th className="px-3 py-2 text-end">Products</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-card">
                {suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-paper/60">
                    <td className="px-3 py-3">
                      <Link href={`/supply/suppliers/${s.id}`} className="font-semibold underline-offset-2 hover:underline">
                        {s.name}
                      </Link>{" "}
                      {s.isDemo ? <DemoTag /> : null}
                    </td>
                    <td className="px-3 py-3 font-mono">{s.phone}</td>
                    <td className="px-3 py-3">{s.city}</td>
                    <td className="px-3 py-3 text-mute">{s.categories.join(", ") || "—"}</td>
                    <td className="px-3 py-3 text-mute">{languageLabel[s.language]}</td>
                    <td className="px-3 py-3 text-end font-mono">{s.products.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        )}
      </div>

      <div className="grid gap-x-8 lg:grid-cols-2">
        <Section title="Add a supplier">
          <Card>
            <ActionForm action={addSupplierAction} resetOnSuccess className="grid gap-4 sm:grid-cols-2">
              <SupplierFields />
              <div className="sm:col-span-2">
                <SubmitButton>Add supplier</SubmitButton>
              </div>
            </ActionForm>
          </Card>
        </Section>

        <Section title="Import from CSV">
          <Card>
            <p className="text-sm text-mute">
              Columns: <span className="font-mono">name, phone, city, categories</span> (optional: language, notes). Categories can be
              separated by <span className="font-mono">;</span>. Rows with a bad or duplicate number are skipped and listed.
            </p>
            <ActionForm action={importSuppliersAction} resetOnSuccess className="mt-4 grid gap-4">
              <label className="text-sm">
                <span className="mb-1.5 block font-semibold">CSV file</span>
                <input type="file" name="file" accept=".csv,text/csv" className="text-sm" />
              </label>
              <FormTextarea
                name="csv"
                label="Or paste rows"
                rows={5}
                mono
                placeholder={"name,phone,city,categories\nAli Traders,0300 1110001,Lahore,lawn suits;kameez fabric"}
              />
              <div>
                <SubmitButton variant="secondary">Import</SubmitButton>
              </div>
            </ActionForm>
          </Card>
        </Section>
      </div>
    </>
  );
}
