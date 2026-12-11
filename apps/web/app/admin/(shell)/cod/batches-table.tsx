"use client";

import {
  Button,
  CourierChip,
  DataCell,
  DataHeader,
  DataRow,
  DataRowGroup,
  DataTable,
  Field,
  IconButton,
  Money,
  Pill,
  RowMenu,
  TextareaField,
  col,
  columns,
  cx,
  formatMoney,
  type MenuEntry,
  type PillTone,
} from "@crackastore/ui";
import { BadgeCheck, Banknote, Download, Eye, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { markBatchPaid, recordPayout } from "@/lib/admin/cod-actions";
import type { SettlementBatch } from "@/lib/data/types";

const cols = columns(col.fixed(112), col.fixed(110), col.fill(), col.fill(), col.fill(), col.fixed(120), col.fixed(36));

export const settlementPill = (s: Pick<SettlementBatch, "status" | "paysOn">): { tone: PillTone; label: string } =>
  s.status === "mismatch"
    ? { tone: "red", label: "Mismatch" }
    : s.status === "paid"
      ? { tone: "green", label: "Paid" }
      : { tone: "blue", label: `Pays ${s.paysOn ?? "soon"}` };

export function BatchesTable({ batches, disputed }: { batches: SettlementBatch[]; disputed: string[] }) {
  const router = useRouter();
  const [payFor, setPayFor] = useState<SettlementBatch | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  const entries = (b: SettlementBatch): MenuEntry[] => [
    { id: "view", label: "View batch", icon: <Eye />, href: `/admin/cod/${encodeURIComponent(b.batch)}` },
    { id: "pay", label: b.status === "paid" ? "Edit payment…" : "Record payment…", icon: <Banknote />, onSelect: () => setPayFor(b) },
    ...(b.status !== "paid"
      ? [
          {
            id: "full",
            label: "Mark paid in full",
            icon: <BadgeCheck />,
            onSelect: () =>
              startTransition(async () => {
                const r = await markBatchPaid(b.batch);
                setMessage(r.ok ? { text: r.message } : { text: r.error, error: true });
                router.refresh();
              }),
          } as MenuEntry,
        ]
      : []),
    ...(disputed.includes(b.batch)
      ? [{ id: "proof", label: "Download proof pack", icon: <Download />, href: `/admin/cod/export?batch=${encodeURIComponent(b.batch)}` } as MenuEntry]
      : []),
  ];

  return (
    <>
      {message ? (
        <p aria-live="polite" className={cx("mb-2 text-sm", message.error ? "text-red" : "text-mute")}>
          {pending ? "Working…" : message.text}
        </p>
      ) : null}
      <div className="overflow-x-auto">
        <DataTable label="Settlement batches" columns={cols} className="min-w-170">
          <DataHeader>
            <DataCell header>Courier</DataCell>
            <DataCell header>Batch</DataCell>
            <DataCell header align="end">Expected</DataCell>
            <DataCell header align="end">Remitted</DataCell>
            <DataCell header align="end">Outstanding</DataCell>
            <DataCell header>Status</DataCell>
            <DataCell header>
              <span className="sr-only">Actions</span>
            </DataCell>
          </DataHeader>
          <DataRowGroup>
            {batches.map((b) => {
              const pill = settlementPill(b);
              const outstanding = b.expected - b.remitted;
              const href = `/admin/cod/${encodeURIComponent(b.batch)}`;
              return (
                <DataRow key={b.id} state={b.status === "mismatch" ? "error" : "default"}>
                  <DataCell>
                    <CourierChip courier={b.courier} className="font-semibold" />
                  </DataCell>
                  <DataCell mono>
                    <Link href={href} className="font-medium hover:underline">
                      {b.batch}
                    </Link>
                  </DataCell>
                  <DataCell align="end"><Money amount={b.expected} /></DataCell>
                  <DataCell align="end"><Money amount={b.remitted} /></DataCell>
                  <DataCell align="end">
                    <Money amount={outstanding} className={cx(b.status === "mismatch" && "text-red")} />
                  </DataCell>
                  <DataCell>
                    <Pill tone={pill.tone}>{pill.label}</Pill>
                  </DataCell>
                  <DataCell>
                    <RowMenu label={`Batch ${b.batch}`} entries={entries(b)} disabled={pending} />
                  </DataCell>
                </DataRow>
              );
            })}
          </DataRowGroup>
        </DataTable>
      </div>
      <PayoutDialog
        key={payFor?.id ?? "none"}
        batch={payFor}
        onClose={() => setPayFor(null)}
        onDone={(text, error) => {
          setMessage({ text, error });
          setPayFor(null);
          router.refresh();
        }}
      />
    </>
  );
}

/** Record what reached the bank for a batch. */
export function PayoutDialog({
  batch,
  onClose,
  onDone,
}: {
  batch: SettlementBatch | null;
  onClose: () => void;
  onDone: (message: string, error?: boolean) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [amount, setAmount] = useState(batch ? String((batch.status === "paid" ? batch.remitted : batch.expected) / 100) : "");
  const [reference, setReference] = useState(batch?.reference ?? "");
  const [note, setNote] = useState(batch?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (batch && !d.open) d.showModal();
    if (!batch && d.open) d.close();
  }, [batch]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="payout-title"
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-card border border-line bg-card p-6 text-ink shadow-pop backdrop:bg-ink/40"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!batch) return;
          startTransition(async () => {
            const r = await recordPayout(batch.batch, { amount, reference, note });
            if (!r.ok) return setError(r.error);
            onDone(r.message);
          });
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="payout-title" className="font-display text-title font-semibold tracking-display">
              Record payment · {batch?.batch}
            </h2>
            <p className="mt-1 text-sm text-mute">Expected {batch ? formatMoney(batch.expected) : ""}. Enter what reached your bank.</p>
          </div>
          <IconButton label="Close" icon={<X />} tone="ghost" size="sm" onClick={onClose} />
        </div>
        <div className="mt-5 flex flex-col gap-4">
          <Field label="Amount received" prefix="Rs" mono inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          <Field label="Bank reference (optional)" mono value={reference} maxLength={80} placeholder="e.g. IBFT 0034 2281" onChange={(e) => setReference(e.target.value)} />
          <TextareaField label="Note (optional)" rows={2} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
          {error ? <p className="text-sm text-red">{error}</p> : null}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending || !amount.trim()}>
            {pending ? "Saving…" : "Save payment"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
