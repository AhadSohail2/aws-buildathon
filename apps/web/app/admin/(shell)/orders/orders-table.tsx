"use client";

import {
  Checkbox,
  CourierChip,
  DataCell,
  DataHeader,
  DataRow,
  DataRowGroup,
  DataTable,
  Menu,
  Money,
  RowMenu,
  Pill,
  buttonClassName,
  col,
  columns,
  type CourierId,
  type MenuEntry,
} from "@crackastore/ui";
import { Ban, ChevronDown, Copy, Download, ExternalLink, MessageCircle, PackageCheck, Printer, Tags, Truck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { LabelManager } from "@/components/admin/label-manager";
import { LabelPill } from "@/components/admin/order-label";
import { bulkOrderAction, setOrderLabel, type BulkOp, type BulkResult } from "@/lib/admin/order-actions";
import type { OrderLabel, OrderLabelSummary } from "@/lib/data/types";
import { STAGE_META, canMove, type OrderStage } from "@/lib/orders/status";

export interface OrderRow {
  id: string;
  number: number;
  customer: string;
  city: string;
  phone: string;
  address: string;
  placed: string;
  placedAt: string;
  courier: CourierId | null;
  stage: OrderStage;
  total: number;
  labels: OrderLabel[];
  trackingNo?: string;
  trackingUrl: string;
  needsAttention?: boolean;
}

const cols = columns(col.fixed(28), col.fixed(72), col.fill(), col.fixed(140), col.fixed(116), col.fixed(176), col.fixed(96), col.fixed(36));

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function summary(verb: string, r: BulkResult) {
  const parts = [`${verb} ${plural(r.done.length, "order")}.`];
  if (r.skipped.length) {
    const why = r.skipped.slice(0, 3).map((s) => `#${s.number}: ${s.reason}`).join(" · ");
    parts.push(`Skipped ${r.skipped.length} (${why}${r.skipped.length > 3 ? " …" : ""}).`);
  }
  return parts.join(" ");
}

/** CSV the merchant can open in Excel; values quoted, formulas neutralised. */
function toCsv(rows: OrderRow[]) {
  const cell = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const head = ["Order", "Placed", "Customer", "Phone", "City", "Address", "Courier", "Tracking no.", "Status", "COD (Rs)", "Labels"];
  const body = rows.map((r) =>
    [
      r.number, r.placedAt, r.customer, r.phone, r.city, r.address, r.courier ?? "", r.trackingNo ?? "",
      STAGE_META[r.stage].label, (r.total / 100).toFixed(0), r.labels.map((l) => l.name).join("; "),
    ].map(cell).join(","),
  );
  return [head.map(cell).join(","), ...body].join("\r\n");
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

export function OrdersTable({ rows, labels }: { rows: OrderRow[]; labels: OrderLabelSummary[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [message, setMessage] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<number[] | null>(null);
  const [managing, setManaging] = useState(false);
  const [pending, startTransition] = useTransition();

  // Drop selections that are no longer on the page (after filtering).
  const visible = useMemo(() => new Set(rows.map((r) => r.number)), [rows]);
  const chosen = rows.filter((r) => selected.has(r.number) && visible.has(r.number));
  const all = rows.length > 0 && chosen.length === rows.length;

  const toggle = (n: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });

  const run = (verb: string, numbers: number[], op: BulkOp) =>
    startTransition(async () => {
      const r = await bulkOrderAction(numbers, op);
      setMessage(summary(verb, r));
      setSelected(new Set());
      setConfirm(null);
      router.refresh();
    });

  const label = (numbers: number[], l: OrderLabel, on: boolean) =>
    startTransition(async () => {
      const r = await setOrderLabel(numbers, l.id, on);
      setMessage(r.ok ? (r.message ?? null) : r.error);
      router.refresh();
    });

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage(`${what} copied.`);
    } catch {
      setMessage(text);
    }
  };

  const count = (stage: OrderStage) => chosen.filter((r) => canMove(r.stage, stage)).length;
  const printable = chosen.filter((r) => r.trackingNo);
  const nums = chosen.map((r) => r.number);

  const bulkEntries: MenuEntry[] = [
    { id: "pack", label: "Confirm & mark packed", icon: <PackageCheck />, hint: count("packed"), disabled: !count("packed"), onSelect: () => run("Packed", nums, "pack") },
    { id: "book", label: "Book with courier", icon: <Truck />, hint: count("booked"), disabled: !count("booked"), onSelect: () => run("Booked", nums, "book") },
    {
      id: "print", label: "Print labels", icon: <Printer />, hint: printable.length, disabled: !printable.length,
      href: `/admin/dispatch/labels?orders=${printable.map((r) => r.number).join(",")}`, newTab: true,
    },
    { id: "csv", label: "Export to CSV", icon: <Download />, onSelect: () => download(`orders-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(chosen)) },
    { kind: "separator", id: "s1" },
    { kind: "heading", id: "h-add", label: "Add label" },
    ...(labels.length
      ? labels.map((l): MenuEntry => ({
          id: `add-${l.id}`, label: <LabelPill label={l} />,
          checked: chosen.every((r) => r.labels.some((x) => x.id === l.id)),
          onSelect: () => label(nums, l, !chosen.every((r) => r.labels.some((x) => x.id === l.id))),
        }))
      : [{ id: "none", label: "No labels yet", disabled: true } as MenuEntry]),
    { id: "manage", label: "Manage labels…", icon: <Tags />, onSelect: () => setManaging(true) },
    { kind: "separator", id: "s2" },
    { id: "cancel", label: "Cancel orders", icon: <Ban />, danger: true, hint: count("cancelled"), disabled: !count("cancelled"), onSelect: () => setConfirm(chosen.filter((r) => canMove(r.stage, "cancelled")).map((r) => r.number)) },
  ];

  const rowEntries = (r: OrderRow): MenuEntry[] => [
    { id: "open", label: "Open order", icon: <ExternalLink />, href: `/admin/orders/${r.number}` },
    ...(canMove(r.stage, "packed") ? [{ id: "pack", label: "Confirm & mark packed", icon: <PackageCheck />, onSelect: () => run("Packed", [r.number], "pack") }] : []),
    ...(canMove(r.stage, "booked") ? [{ id: "book", label: "Book with courier", icon: <Truck />, onSelect: () => run("Booked", [r.number], "book") }] : []),
    ...(r.trackingNo ? [{ id: "print", label: "Print label", icon: <Printer />, href: `/admin/dispatch/labels?orders=${r.number}`, newTab: true }] : []),
    { id: "wa", label: "Message on WhatsApp", icon: <MessageCircle />, href: `https://wa.me/${r.phone.replace(/\D/g, "")}`, newTab: true },
    { id: "track", label: "Copy tracking link", icon: <Copy />, onSelect: () => copy(r.trackingUrl, "Tracking link") },
    { kind: "separator", id: "s1" },
    { kind: "heading", id: "h", label: "Labels" },
    ...labels.map((l): MenuEntry => {
      const on = r.labels.some((x) => x.id === l.id);
      return { id: `l-${l.id}`, label: <LabelPill label={l} />, checked: on, onSelect: () => label([r.number], l, !on) };
    }),
    { id: "manage", label: labels.length ? "Manage labels…" : "Create a label…", icon: <Tags />, onSelect: () => setManaging(true) },
    ...(canMove(r.stage, "cancelled")
      ? [{ kind: "separator", id: "s2" } as MenuEntry, { id: "cancel", label: "Cancel order", icon: <Ban />, danger: true, onSelect: () => setConfirm([r.number]) }]
      : []),
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-11 flex-wrap items-center gap-3">
        {chosen.length ? (
          <>
            <span className="text-sm font-semibold">{plural(chosen.length, "order")} selected</span>
            <Menu
              label={`Actions for ${plural(chosen.length, "order")}`}
              trigger={
                <>
                  Actions
                  <ChevronDown aria-hidden />
                </>
              }
              triggerClassName={buttonClassName({ variant: "primary", size: "sm" })}
              entries={bulkEntries}
              disabled={pending}
              panelClassName="w-72"
            />
            <button type="button" className="text-sm text-mute underline-offset-4 hover:text-ink hover:underline" onClick={() => setSelected(new Set())}>
              Clear selection
            </button>
          </>
        ) : (
          <span className="text-sm text-mute">Select orders to pack, book, label or export several at once.</span>
        )}
        <p aria-live="polite" className="ms-auto text-sm text-mute">
          {pending ? "Working…" : message}
        </p>
      </div>

      <div className="overflow-x-auto">
        <DataTable label="Orders" columns={cols} className="min-w-230">
          <DataHeader>
            <DataCell header>
              <Checkbox
                aria-label={all ? "Unselect all orders" : "Select all orders on this page"}
                checked={all}
                indeterminate={chosen.length > 0 && !all}
                onChange={() => setSelected(all ? new Set() : new Set(rows.map((r) => r.number)))}
              />
            </DataCell>
            <DataCell header>Order</DataCell>
            <DataCell header>Customer</DataCell>
            <DataCell header>Placed</DataCell>
            <DataCell header>Courier</DataCell>
            <DataCell header>Status</DataCell>
            <DataCell header align="end">
              COD
            </DataCell>
            <DataCell header>
              <span className="sr-only">Actions</span>
            </DataCell>
          </DataHeader>
          <DataRowGroup>
            {rows.map((r) => {
              const meta = STAGE_META[r.stage];
              return (
                <DataRow key={r.id} divided state={selected.has(r.number) ? "selected" : "default"}>
                  <DataCell>
                    <Checkbox aria-label={`Select order #${r.number}`} checked={selected.has(r.number)} onChange={() => toggle(r.number)} />
                  </DataCell>
                  <DataCell mono>
                    <Link href={`/admin/orders/${r.number}`} className="font-medium hover:underline">
                      #{r.number}
                    </Link>
                  </DataCell>
                  <DataCell>
                    <Link href={`/admin/orders/${r.number}`} className="block truncate font-semibold hover:underline">
                      {r.customer}
                    </Link>
                    <p className="truncate text-xs text-mute">{r.city}</p>
                    {r.labels.length ? (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {r.labels.map((l) => (
                          <LabelPill key={l.id} label={l} />
                        ))}
                      </div>
                    ) : null}
                  </DataCell>
                  <DataCell muted className="text-xs">
                    {r.placed}
                  </DataCell>
                  <DataCell>{r.courier ? <CourierChip courier={r.courier} /> : <span className="text-xs text-mute">—</span>}</DataCell>
                  <DataCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Pill tone={meta.tone}>{meta.label}</Pill>
                      {r.needsAttention ? <Pill tone="red">Needs attention</Pill> : null}
                    </div>
                  </DataCell>
                  <DataCell align="end">
                    <Money amount={r.total} />
                  </DataCell>
                  <DataCell>
                    <RowMenu label={`Order #${r.number}`} entries={rowEntries(r)} disabled={pending} />
                  </DataCell>
                </DataRow>
              );
            })}
          </DataRowGroup>
        </DataTable>
      </div>

      <ConfirmDialog
        open={confirm !== null}
        title={confirm && confirm.length > 1 ? `Cancel ${confirm.length} orders?` : `Cancel order #${confirm?.[0] ?? ""}?`}
        confirmLabel="Cancel orders"
        danger
        pending={pending}
        onConfirm={() => confirm && run("Cancelled", confirm, "cancel")}
        onClose={() => setConfirm(null)}
      >
        Stock goes back on the shelf. Booked parcels are cancelled with the courier first. This can’t be undone.
      </ConfirmDialog>
      <LabelManager open={managing} labels={labels} onClose={() => setManaging(false)} />
    </div>
  );
}
