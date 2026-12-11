"use client";

import {
  Button,
  ButtonLink,
  COURIERS,
  Card,
  CardDescription,
  CardTitle,
  Checkbox,
  CourierChip,
  DataCell,
  DataHeader,
  DataRow,
  DataRowGroup,
  DataTable,
  Eyebrow,
  Field,
  Meter,
  Money,
  PageHeader,
  Pager,
  Pill,
  RowMenu,
  Segmented,
  Select,
  col,
  columns,
  cx,
  formatMoney,
  type CourierId,
  type MenuEntry,
  type PillTone,
} from "@crackastore/ui";
import { Ban, Check, ExternalLink, MapPin, MessageCircle, Printer, ScanBarcode, TriangleAlert, Undo2, X, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { bookParcels, fixOrderCity, recordScan } from "@/lib/admin/actions";
import { changeOrderStatus } from "@/lib/admin/order-actions";
import type { Handover, ScanEvent } from "@/lib/data/types";

export interface ReadyRow {
  id: string;
  number: number;
  customer: string;
  phone: string;
  cityInput: string;
  city: string | null;
  courier: CourierId | null;
  weightKg: number;
  cod: number;
  trackingNo?: string;
}

interface ScanLookup {
  number: number;
  courier: CourierId;
  customer: string;
  city: string;
  cod: number;
  returned: boolean;
}

type Scan = ScanEvent & { time: string };
type Filter = "all" | "fix" | "booked";

const cols = columns(col.fixed(28), col.fixed(64), col.fill(), col.fixed(124), col.fixed(72), col.fixed(96), col.fixed(36));
const PER_PAGE = 25;

/** Very small "did you mean" for misspelt cities: same first 3 letters. */
function suggestCity(input: string, cities: string[]): string | null {
  const head = input.trim().toLowerCase().slice(0, 3);
  return cities.find((c) => c.toLowerCase().startsWith(head)) ?? null;
}

export function DispatchStation({
  clock,
  rows: initialRows,
  bookedRows,
  handover,
  scans: initialScans,
  cities,
  courierRules,
}: {
  clock: string;
  rows: ReadyRow[];
  /** Booked, waiting for the courier to pick up. */
  bookedRows: ReadyRow[];
  handover: Handover | null;
  scans: Scan[];
  cities: string[];
  /** City → courier auto-pick rules, from the server. */
  courierRules: Record<string, CourierId>;
}) {
  const [rows, setRows] = useState(initialRows);
  const [booked, setBooked] = useState<ReadyRow[]>(bookedRows);
  const [page, setPage] = useState(1);
  const [cityFor, setCityFor] = useState<ReadyRow | null>(null);
  const [cancelFor, setCancelFor] = useState<ReadyRow | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(initialRows.filter((r) => r.courier).slice(0, 5).map((r) => r.id)),
  );
  const [notice, setNotice] = useState<string | null>(null);

  const needsFix = rows.filter((r) => !r.courier);
  const shown = filter === "fix" ? needsFix : filter === "booked" ? booked : rows;
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const current = Math.min(page, pages);
  const paged = shown.slice((current - 1) * PER_PAGE, current * PER_PAGE);
  const selectable = shown.filter((r) => r.courier && filter !== "booked");
  const selectedRows = rows.filter((r) => selected.has(r.id));
  const totalCod = rows.reduce((s, r) => s + r.cod, 0);

  const allSelected = selectable.length > 0 && selectable.every((r) => selected.has(r.id));
  const someSelected = selectable.some((r) => selected.has(r.id));

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleAll = () =>
    setSelected((s) => {
      const next = new Set(s);
      selectable.forEach((r) => (allSelected ? next.delete(r.id) : next.add(r.id)));
      return next;
    });

  const [busy, startTransition] = useTransition();
  const router = useRouter();

  const fixCity = (row: ReadyRow, city: string) =>
    startTransition(async () => {
      const { courier } = await fixOrderCity(row.number, city);
      setRows((rs) => rs.map((r) => (r.id === row.id ? { ...r, city, courier: courier ?? courierRules[city] ?? null } : r)));
      setNotice(`#${row.number} now ships to ${city}.`);
    });

  const removeRow = (row: ReadyRow) => setRows((rs) => rs.filter((r) => r.id !== row.id));
  const unpack = (row: ReadyRow) =>
    startTransition(async () => {
      const r = await changeOrderStatus(row.number, "to_confirm");
      setNotice(r.ok ? `#${row.number} moved back to “To confirm”.` : r.error);
      if (r.ok) removeRow(row);
    });
  const cancel = (row: ReadyRow) =>
    startTransition(async () => {
      const r = await changeOrderStatus(row.number, "cancelled");
      setNotice(r.ok ? `#${row.number} cancelled. Stock is back.` : r.error);
      if (r.ok) {
        removeRow(row);
        setBooked((b) => b.filter((x) => x.id !== row.id));
      }
      setCancelFor(null);
      router.refresh();
    });

  const rowEntries = (r: ReadyRow): MenuEntry[] => [
    { id: "open", label: "Open order", icon: <ExternalLink />, href: `/admin/orders/${r.number}` },
    ...(filter === "booked" || r.trackingNo
      ? [{ id: "print", label: "Print label", icon: <Printer />, href: `/admin/dispatch/labels?orders=${r.number}`, newTab: true } as MenuEntry]
      : [{ id: "city", label: r.courier ? "Change city…" : "Fix city…", icon: <MapPin />, onSelect: () => setCityFor(r) } as MenuEntry]),
    { id: "wa", label: "Message on WhatsApp", icon: <MessageCircle />, href: `https://wa.me/${r.phone.replace(/\D/g, "")}`, newTab: true },
    ...(filter !== "booked" ? [{ id: "unpack", label: "Back to “To confirm”", icon: <Undo2 />, onSelect: () => unpack(r) } as MenuEntry] : []),
    { kind: "separator", id: "s" },
    { id: "cancel", label: filter === "booked" ? "Cancel booking & order" : "Cancel order", icon: <Ban />, danger: true, onSelect: () => setCancelFor(r) },
  ];

  const book = () =>
    startTransition(async () => {
      if (selectedRows.length === 0) return;
      const res = await bookParcels(selectedRows.map((r) => r.number));
      const done = new Set(res.booked.map((b) => b.number));
      setBooked((b) => [...selectedRows.filter((r) => done.has(r.number)), ...b]);
      setRows((rs) => rs.filter((r) => !done.has(r.number)));
      setSelected(new Set());
      setNotice(
        res.failed.length
          ? `Booked ${res.booked.length}. ${res.failed.length} need attention: ${res.failed.map((f) => `#${f.number} ${f.error}`).join("; ")}`
          : `Booked ${res.booked.length} parcels. Labels are ready to print.`,
      );
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={`Dispatch station · ${clock}`}
        title="Ship it right, once."
        actions={
          <ButtonLink
            href={`/admin/dispatch/labels${booked.length ? `?orders=${booked.map((b) => b.number).join(",")}` : ""}`}
            target="_blank"
            variant="secondary"
            icon={<Printer aria-hidden />}
          >
            {booked.length ? `Print ${booked.length} labels · 4×6` : "Print booked labels · 4×6"}
          </ButtonLink>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_26.5rem]">
        <Card className="flex min-h-160 flex-col">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Ready to ship</CardTitle>
              <CardDescription>
                {rows.length} packed orders · {formatMoney(totalCod)} in COD
              </CardDescription>
            </div>
            <Segmented<Filter>
              aria-label="Show"
              size="sm"
              value={filter}
              onValueChange={(f) => {
                setFilter(f);
                setPage(1);
              }}
              options={[
                { value: "all", label: "All", count: rows.length },
                { value: "fix", label: "Needs fix", count: needsFix.length },
                { value: "booked", label: "Awaiting pickup", count: booked.length },
              ]}
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-row bg-gold-wash px-4 py-3">
            <Zap aria-hidden className="size-4.5 stroke-[1.75] text-gold" />
            <p className="flex-1 text-sm" aria-live="polite">
              {notice ?? `${selectedRows.length} selected · couriers auto-picked by city and cheapest rate`}
            </p>
            <Button size="sm" onClick={book} disabled={selectedRows.length === 0 || busy}>
              {busy ? "Working…" : `Book ${selectedRows.length} parcels`}
            </Button>
          </div>

          <div className="mt-4 flex-1 overflow-x-auto">
            <DataTable label="Ready to ship" columns={cols} className="min-w-150">
              <DataHeader>
                <DataCell header>
                  {filter !== "booked" ? (
                    <Checkbox aria-label="Select all orders" checked={allSelected} indeterminate={!allSelected && someSelected} onChange={toggleAll} />
                  ) : null}
                </DataCell>
                <DataCell header>Order</DataCell>
                <DataCell header>Customer</DataCell>
                <DataCell header>Courier</DataCell>
                <DataCell header>Weight</DataCell>
                <DataCell header align="end">
                  COD
                </DataCell>
                <DataCell header>
                  <span className="sr-only">Actions</span>
                </DataCell>
              </DataHeader>
              <DataRowGroup>
                {paged.map((r) => {
                  const suggestion = r.courier ? null : suggestCity(r.cityInput, cities);
                  const sel = selected.has(r.id);
                  return (
                    <DataRow key={r.id} state={!r.courier ? "error" : sel ? "selected" : "default"}>
                      <DataCell>
                        {filter === "booked" ? (
                          <Check aria-label="Booked" className="size-4 text-green" />
                        ) : (
                          <Checkbox
                            aria-label={`Select order ${r.number}`}
                            checked={sel}
                            disabled={!r.courier}
                            invalid={!r.courier}
                            onChange={() => toggle(r.id)}
                          />
                        )}
                      </DataCell>
                      <DataCell mono>
                        <Link href={`/admin/orders/${r.number}`} className="font-medium text-mute hover:text-ink hover:underline">
                          #{r.number}
                        </Link>
                      </DataCell>
                      <DataCell>
                        <Link href={`/admin/orders/${r.number}`} className="block truncate font-semibold hover:underline">
                          {r.customer}
                        </Link>
                        {r.courier ? (
                          <p className="truncate text-xs text-mute">{r.city}</p>
                        ) : (
                          <p className="truncate text-xs text-red">
                            “{r.cityInput}” {suggestion ? <>→ did you mean {suggestion}?</> : "→ pick a city"}
                          </p>
                        )}
                      </DataCell>
                      <DataCell>
                        {r.courier ? (
                          <CourierChip courier={r.courier} />
                        ) : suggestion ? (
                          <button
                            type="button"
                            onClick={() => fixCity(r, suggestion)}
                            className="inline-flex h-7 items-center gap-1.5 rounded-pill bg-red px-3 text-xs font-semibold text-card hover:brightness-95"
                          >
                            <TriangleAlert aria-hidden className="size-3.5" /> Fix city
                          </button>
                        ) : (
                          <Pill tone="red">Pick a city</Pill>
                        )}
                      </DataCell>
                      <DataCell mono muted>
                        {r.weightKg.toFixed(1)} kg
                      </DataCell>
                      <DataCell align="end">
                        <Money amount={r.cod} />
                      </DataCell>
                      <DataCell>
                        <RowMenu label={`Order #${r.number}`} entries={rowEntries(r)} disabled={busy} />
                      </DataCell>
                    </DataRow>
                  );
                })}
              </DataRowGroup>
            </DataTable>
            {shown.length === 0 ? (
              <p className="py-10 text-center text-sm text-mute">
                {filter === "fix" ? "Every city is matched." : filter === "booked" ? "Nothing waiting for pickup." : "Nothing left to ship. Nice."}
              </p>
            ) : null}
          </div>
          <Pager className="mt-4" page={current} perPage={PER_PAGE} total={shown.length} onPage={setPage} />
        </Card>

        <ScanPanel handover={handover} initialScans={initialScans} />
      </div>

      <CityDialog
        key={cityFor?.id ?? "none"}
        row={cityFor}
        cities={cities}
        onPick={(city) => {
          if (cityFor) fixCity(cityFor, city);
          setCityFor(null);
        }}
        onClose={() => setCityFor(null)}
      />
      <ConfirmDialog
        open={cancelFor !== null}
        title={`Cancel order #${cancelFor?.number ?? ""}?`}
        confirmLabel="Cancel order"
        danger
        pending={busy}
        onConfirm={() => cancelFor && cancel(cancelFor)}
        onClose={() => setCancelFor(null)}
      >
        {filter === "booked" ? "The booking is cancelled with the courier first. " : ""}Stock goes back on the shelf. This can’t be undone.
      </ConfirmDialog>
    </div>
  );
}

/** Pick the courier city for an order (typo fix or a different city). */
function CityDialog({ row, cities, onPick, onClose }: { row: ReadyRow | null; cities: string[]; onPick: (city: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [city, setCity] = useState(row?.city ?? suggestCity(row?.cityInput ?? "", cities) ?? "");
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (row && !d.open) d.showModal();
    if (!row && d.open) d.close();
  }, [row]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="city-title"
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-card border border-line bg-card p-6 text-ink shadow-pop backdrop:bg-ink/40"
    >
      <h2 id="city-title" className="font-display text-title font-semibold tracking-display">
        Delivery city for #{row?.number}
      </h2>
      <p className="mt-1 text-sm text-mute">Customer typed “{row?.cityInput}”. We’ll remember this for next time.</p>
      <Select
        className="mt-4"
        label="Courier city"
        value={city}
        placeholder="Pick a city"
        onValueChange={setCity}
        options={cities.map((c) => ({ value: c, label: c }))}
      />
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={!city} onClick={() => onPick(city)}>
          Save city
        </Button>
      </div>
    </dialog>
  );
}

// ------------------------------------------------------------------ scanner

type Result =
  | { kind: "verified"; row: ScanLookup }
  | { kind: "wrong_courier"; row: ScanLookup }
  | { kind: "returned"; row: ScanLookup }
  | { kind: "unknown"; number: string };

const scanPill: Record<ScanEvent["result"], { tone: PillTone; text: (s: Scan) => string }> = {
  verified: { tone: "green", text: (s) => `Verified · ${COURIERS[s.courier].name}` },
  wrong_courier: {
    tone: "red",
    text: (s) => `Belongs to ${COURIERS[s.expectedCourier ?? s.courier].name}, not ${COURIERS[s.courier].name}`,
  },
  returned: { tone: "gold", text: () => "Returned · COD reversed" },
};

function ScanPanel({ handover, initialScans }: { handover: Handover | null; initialScans: Scan[] }) {
  const courier = handover?.courier ?? "postex";
  const [scans, setScans] = useState(initialScans);
  const [code, setCode] = useState("");
  const [scanned, setScanned] = useState(handover?.scanned ?? 0);
  const [result, setResult] = useState<Result | null>(() => {
    const last = handover?.lastVerified;
    return last
      ? { kind: "verified", row: { number: last.orderNumber, courier, customer: last.customer, city: last.city, cod: last.cod, returned: false } }
      : null;
  });

  const onScan = async (e: FormEvent) => {
    e.preventDefault();
    const typed = code;
    const number = Number(typed.replace(/\D/g, ""));
    setCode("");
    // The server decides, records the result and returns what to show.
    const out = await recordScan(number, courier);
    if (out.kind === "unknown") {
      setResult({ kind: "unknown", number: typed });
      return;
    }
    const row: ScanLookup = { number, courier: out.courier, customer: out.customer, city: out.city, cod: out.cod, returned: out.kind === "returned" };
    setResult({ kind: out.kind, row });
    if (out.kind === "verified") setScanned((n) => Math.min(n + 1, handover?.total ?? n + 1));
    const time = new Date(out.at).toLocaleTimeString("en-GB", { hour12: false });
    setScans((s) => [
      { id: `live-${out.at}`, at: out.at, time, orderNumber: number, result: out.kind, courier, expectedCourier: out.courier },
      ...s,
    ].slice(0, 8));
  };

  return (
    <div className="flex flex-col gap-5">
      <Card variant="dark" padding="md">
        <div className="flex items-center justify-between">
          <Eyebrow tone="gold">Scan to verify</Eyebrow>
          <Pill tone="onDark">Scanner connected</Pill>
        </div>

        <div aria-hidden className="relative mt-4 h-44 overflow-hidden rounded-row bg-ink-2">
          {/* viewfinder corners */}
          <span className="absolute start-4 top-4 size-7 border-s-2 border-t-2 border-gold" />
          <span className="absolute end-4 top-4 size-7 border-e-2 border-t-2 border-gold" />
          <span className="absolute start-4 bottom-4 size-7 border-s-2 border-b-2 border-gold" />
          <span className="absolute end-4 bottom-4 size-7 border-e-2 border-b-2 border-gold" />
          <Barcode className="absolute inset-x-16 top-10 h-22 w-[calc(100%-8rem)]" />
          <span className="absolute inset-x-4 top-1/2 h-0.5 bg-gold" />
        </div>

        <form onSubmit={onScan} className="mt-4">
          <Field
            label="Order number"
            hideLabel
            mono
            size="sm"
            prefix={<ScanBarcode aria-hidden />}
            placeholder="Scan a label or type #4821, then Enter"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
          />
        </form>

        <div aria-live="polite">
          {result ? <ScanResult result={result} /> : null}
        </div>

        {handover ? (
          <div className="mt-4">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-semibold">Handover to {COURIERS[courier].name}</span>
              <span className="font-mono text-xs text-paper/60">
                {scanned} of {handover.total} scanned
              </span>
            </div>
            <Meter className="mt-2.5" size="md" onDark tone="gold" value={scanned} max={handover.total} label="Handover progress" />
          </div>
        ) : null}
      </Card>

      <Card className="flex flex-1 flex-col">
        <CardTitle>Recent scans</CardTitle>
        <ul className="mt-3 flex-1">
          {scans.map((s) => {
            const pill = scanPill[s.result];
            return (
              <li key={s.id} className="flex items-center gap-4 border-b border-line py-3 last:border-b-0">
                <span className="font-mono text-xs text-mute">{s.time}</span>
                <Link href={`/admin/orders/${s.orderNumber}`} className="font-mono text-sm font-medium hover:underline">
                  #{s.orderNumber}
                </Link>
                <Pill tone={pill.tone} dot={false} className="ms-auto">
                  {pill.text(s)}
                </Pill>
              </li>
            );
          })}
        </ul>
        {handover ? (
          <dl className="mt-4 grid grid-cols-3 gap-3 rounded-row bg-gold-wash p-4 [&>div]:flex [&>div]:flex-col-reverse">
            <div>
              <dt className="text-xs text-mute">parcels handed over</dt>
              <dd className="font-display text-heading font-semibold">{handover.handedOver}</dd>
            </div>
            <div>
              <dt className="text-xs text-mute">wrong-courier mix-up caught</dt>
              <dd className="font-display text-heading font-semibold">{handover.wrongCourierCaught}</dd>
            </div>
            <div>
              <dt className="text-xs text-mute">COD reversed on return</dt>
              <dd>
                <Money amount={handover.codReversed} variant="display" className="text-title" />
              </dd>
            </div>
          </dl>
        ) : null}
      </Card>
    </div>
  );
}

function ScanResult({ result }: { result: Result }) {
  if (result.kind === "unknown") {
    return (
      <div className="mt-4 flex items-center gap-4 rounded-row bg-ink-2 p-4">
        <span className="flex size-11 items-center justify-center rounded-full bg-red text-card">
          <X aria-hidden className="size-5" />
        </span>
        <div>
          <p className="font-display text-title font-semibold">Not found</p>
          <p className="text-sm text-paper/70">No order {result.number} in this store.</p>
        </div>
      </div>
    );
  }
  const { row } = result;
  const ok = result.kind === "verified";
  const title = ok ? "Parcel verified" : result.kind === "returned" ? "Returned parcel" : "Wrong courier";
  return (
    <div className="mt-4 flex items-center gap-4 rounded-row bg-ink-2 p-4">
      <span
        className={cx(
          "flex size-11 shrink-0 items-center justify-center rounded-full text-card",
          ok ? "bg-whatsapp" : result.kind === "returned" ? "bg-gold text-ink" : "bg-red",
        )}
      >
        {ok ? <Check aria-hidden className="size-5 stroke-3" /> : <TriangleAlert aria-hidden className="size-5" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-display text-title font-semibold">{title}</p>
        <p className="truncate text-sm text-paper/70">
          #{row.number} · {row.customer} · {result.kind === "wrong_courier" ? `belongs to ${COURIERS[row.courier].name}` : row.city}
        </p>
      </div>
      <Money amount={row.cod} className="text-sm text-gold" />
    </div>
  );
}

/** Decorative barcode with deterministic bar widths. */
function Barcode({ className }: { className?: string }) {
  const widths = Array.from({ length: 60 }, (_, i) => (((i * 37) % 7) + 1) * 0.7);
  const xs = widths.map((_, i) => widths.slice(0, i).reduce((s, w) => s + w + 1.4, 6));
  const total = (xs.at(-1) ?? 0) + (widths.at(-1) ?? 0) + 6;
  return (
    <svg viewBox={`0 0 ${total} 80`} preserveAspectRatio="none" className={className}>
      <rect width={total} height="80" fill="var(--card)" />
      {widths.map((w, i) => (i % 2 === 0 ? <rect key={i} x={xs[i]} y="6" width={w} height="68" fill="var(--ink)" /> : null))}
    </svg>
  );
}
