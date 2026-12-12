"use client";

import {
  Button,
  ButtonLink,
  Card,
  CardDescription,
  CardTitle,
  Checkbox,
  DataCell,
  DataHeader,
  DataRow,
  DataRowGroup,
  DataTable,
  PageHeader,
  Pill,
  Segmented,
  SelectField,
  col,
  columns,
  cx,
  formatMoney,
} from "@crackastore/ui";
import { Check, Download, FileUp } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { importProducts, type ImportResult } from "@/lib/catalog/actions";
import {
  IMPORT_FIELDS,
  PRODUCT_CSV_TEMPLATE,
  autoMap,
  parseCsv,
  planImport,
  rowsToRaw,
  type ImportField,
} from "@/lib/catalog/csv";

/** Not in Figma yet: four-step import built from the shared components. */

const STEPS = ["Upload", "Match columns", "Review", "Import"] as const;
const mapCols = columns(col.fill(), col.fill(2), col.fixed(220));

export function ImportWizard() {
  const [step, setStep] = useState(0);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<string[][]>([]);
  const [error, setError] = useState<string | null>(null);
  const [mapping, setMapping] = useState<Partial<Record<ImportField, number>>>({});
  const [updateExisting, setUpdateExisting] = useState(true);
  const [status, setStatus] = useState<"draft" | "active">("draft");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, startTransition] = useTransition();

  const header = rows[0] ?? [];
  const body = useMemo(() => rows.slice(1), [rows]);
  const raw = useMemo(() => rowsToRaw(body, mapping), [body, mapping]);
  const plan = useMemo(() => planImport(raw, { status }), [raw, status]);
  const missingRequired = IMPORT_FIELDS.filter((f) => f.required && mapping[f.field] === undefined);

  const load = async (file: File) => {
    setError(null);
    if (file.size > 5 * 1024 * 1024) return setError("Keep the file under 5 MB.");
    const parsed = parseCsv(await file.text());
    if (parsed.length < 2) return setError("That file has no product rows.");
    setFileName(file.name);
    setRows(parsed);
    setMapping(autoMap(parsed[0]!));
    setStep(1);
  };

  const run = () =>
    startTransition(async () => {
      setResult(await importProducts(raw, { updateExisting, status }));
      setStep(3);
    });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Catalog · Import" title="Import products" actions={<ButtonLink href="/admin/products" variant="secondary">Back to products</ButtonLink>} />

      <ol className="flex flex-wrap gap-2" aria-label="Import steps">
        {STEPS.map((s, i) => (
          <li
            key={s}
            aria-current={i === step ? "step" : undefined}
            className={cx(
              "flex items-center gap-2 rounded-pill px-3.5 py-1.5 text-sm font-medium",
              i === step ? "bg-ink text-paper" : i < step ? "bg-green-soft text-green" : "bg-sand/60 text-mute",
            )}
          >
            <span className="font-mono text-xs">{i < step ? <Check aria-hidden className="size-3.5" /> : i + 1}</span>
            {s}
          </li>
        ))}
      </ol>

      {step === 0 ? (
        <Card className="flex flex-col items-start gap-4">
          <CardTitle>Upload a CSV</CardTitle>
          <CardDescription>
            Export from Shopify, WooCommerce, a spreadsheet or your old system — or download our template and fill it in. We need at least name, SKU and price. Prices are in rupees.
          </CardDescription>
          <Button
            type="button"
            variant="secondary"
            icon={<Download aria-hidden />}
            onClick={() => {
              const url = URL.createObjectURL(new Blob(["\uFEFF" + PRODUCT_CSV_TEMPLATE], { type: "text/csv;charset=utf-8" }));
              const a = Object.assign(document.createElement("a"), { href: url, download: "crackastore-products-template.csv" });
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            Download CSV template
          </Button>
          <label className="flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-row border border-dashed border-line bg-paper px-6 py-12 text-center hover:border-mute has-focus-visible:outline-2 has-focus-visible:outline-focus">
            <FileUp aria-hidden className="size-6 text-mute" />
            <span className="text-md font-semibold">Choose a .csv file</span>
            <span className="text-xs text-mute">Up to 5,000 rows · .csv only</span>
            <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
          </label>
          {error ? <p role="alert" className="text-sm text-red">{error}</p> : null}
        </Card>
      ) : null}

      {step === 1 ? (
        <Card className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Match your columns</CardTitle>
              <CardDescription>
                {fileName} · {body.length} rows. We matched what we could; check the rest.
              </CardDescription>
            </div>
            {missingRequired.length ? <Pill tone="red">Match {missingRequired.map((f) => f.label).join(", ")}</Pill> : <Pill tone="green">Required fields matched</Pill>}
          </div>
          <div className="overflow-x-auto">
            <DataTable label="Column matching" columns={mapCols} className="min-w-160">
              <DataHeader>
                <DataCell header>CrackAStore field</DataCell>
                <DataCell header>Sample values</DataCell>
                <DataCell header>Your column</DataCell>
              </DataHeader>
              <DataRowGroup>
                {IMPORT_FIELDS.map((f) => {
                  const idx = mapping[f.field];
                  const samples = idx === undefined ? [] : body.slice(0, 3).map((r) => r[idx] ?? "");
                  return (
                    <DataRow key={f.field} state={f.required && idx === undefined ? "error" : "default"}>
                      <DataCell>
                        <span className="font-semibold">{f.label}</span>
                        {f.required ? <span className="ms-1 text-xs text-mute">required</span> : null}
                      </DataCell>
                      <DataCell mono muted className="truncate text-xs">
                        {samples.length ? samples.map((v) => v || "—").join(" · ") : "Not imported"}
                      </DataCell>
                      <DataCell>
                        <SelectField
                          label={`Column for ${f.label}`}
                          hideLabel
                          size="sm"
                          value={idx === undefined ? "" : String(idx)}
                          options={[{ value: "", label: "Don’t import" }, ...header.map((h, i) => ({ value: String(i), label: h || `Column ${i + 1}` }))]}
                          onChange={(e) =>
                            setMapping((m) => {
                              const next = { ...m };
                              if (e.target.value === "") delete next[f.field];
                              else next[f.field] = Number(e.target.value);
                              return next;
                            })
                          }
                        />
                      </DataCell>
                    </DataRow>
                  );
                })}
              </DataRowGroup>
            </DataTable>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setStep(0)}>
              Back
            </Button>
            <Button disabled={missingRequired.length > 0} onClick={() => setStep(2)}>
              Review {body.length} rows
            </Button>
          </div>
        </Card>
      ) : null}

      {step === 2 ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <Card className="flex flex-col gap-4">
            <CardTitle>Review</CardTitle>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-row bg-green-soft p-4 text-green">
                <p className="font-display text-stat font-semibold">{plan.ready.length}</p>
                <p className="text-sm">ready to import</p>
              </div>
              <div className={cx("rounded-row p-4", plan.attention.length ? "bg-red-wash text-red" : "bg-paper text-mute")}>
                <p className="font-display text-stat font-semibold">{plan.attention.length}</p>
                <p className="text-sm">need attention (skipped)</p>
              </div>
            </div>
            {plan.attention.length ? (
              <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto">
                {plan.attention.map((a) => (
                  <li key={a.line} className="rounded-row bg-red-wash px-4 py-2.5 text-sm">
                    <span className="font-mono text-xs text-mute">Line {a.line}</span> <span className="font-semibold">{a.name || "Untitled"}</span>
                    <span className="block text-xs text-red">{Object.values(a.errors).join(" ")}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {plan.ready.length ? (
              <p className="text-sm text-mute">
                First: <span className="font-semibold text-ink">{plan.ready[0]!.value.name}</span> · {formatMoney(plan.ready[0]!.value.price)} ·{" "}
                {plan.ready[0]!.value.stock} in stock
              </p>
            ) : null}
          </Card>
          <Card className="flex flex-col gap-4">
            <CardTitle>Import options</CardTitle>
            <Checkbox label="Update products that already have the same SKU" checked={updateExisting} onChange={(e) => setUpdateExisting(e.target.checked)} />
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Status when the file doesn’t say</span>
              <Segmented<"draft" | "active">
                aria-label="Default status"
                variant="light"
                fullWidth
                value={status}
                onValueChange={setStatus}
                options={[
                  { value: "draft", label: "Draft" },
                  { value: "active", label: "Active" },
                ]}
              />
            </div>
            <div className="mt-auto flex gap-2">
              <Button variant="secondary" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button className="flex-1" disabled={plan.ready.length === 0 || pending} onClick={run}>
                {pending ? "Importing…" : `Import ${plan.ready.length} products`}
              </Button>
            </div>
          </Card>
        </div>
      ) : null}

      {step === 3 && result?.error ? (
        <Card variant="danger" className="flex flex-col items-start gap-3" aria-live="polite">
          <CardTitle>Nothing imported</CardTitle>
          <p className="text-sm">{result.error}</p>
          <Button variant="secondary" onClick={() => setStep(2)}>
            Back to review
          </Button>
        </Card>
      ) : null}

      {step === 3 && result && !result.error ? (
        <Card className="flex flex-col items-start gap-4" aria-live="polite">
          <CardTitle>Import finished</CardTitle>
          <p className="text-md">
            <strong>{result.created}</strong> created · <strong>{result.updated}</strong> updated · <strong>{result.skipped}</strong> skipped
            {result.attention.length ? ` · ${result.attention.length} rows need attention` : ""}
          </p>
          <ButtonLink href="/admin/products">See your products</ButtonLink>
        </Card>
      ) : null}
    </div>
  );
}
