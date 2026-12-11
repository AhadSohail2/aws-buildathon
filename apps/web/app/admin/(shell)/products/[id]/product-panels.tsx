"use client";

import { Button, Field, IconButton, Menu, Pill, Segmented, Select, buttonClassName, type MenuEntry } from "@crackastore/ui";
import { Copy, Eye, EyeOff, ExternalLink, MoreHorizontal, PackagePlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { adjustStock, duplicateProduct, setProductStatus } from "@/lib/catalog/admin-actions";
import { stockState } from "@/lib/catalog/query";
import type { InventoryReason } from "@/lib/data/types";

export const REASON_LABELS: Record<InventoryReason, string> = {
  received: "Received stock",
  correction: "Count correction",
  damaged: "Damaged or lost",
  returned: "Customer return",
  sold: "Sold",
  cancelled: "Order cancelled",
  imported: "CSV import",
};

/** "⋯" next to Save on the product page. */
export function ProductHeaderMenu({ id, status, storeUrl }: { id: string; status: "active" | "draft"; storeUrl: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const entries: MenuEntry[] = [
    { id: "view", label: status === "active" ? "View on your store" : "Preview on your store", icon: <ExternalLink />, href: storeUrl, newTab: true },
    {
      id: "status",
      label: status === "active" ? "Hide from store (draft)" : "Publish to store",
      icon: status === "active" ? <EyeOff /> : <Eye />,
      onSelect: () =>
        startTransition(async () => {
          const r = await setProductStatus(id, status === "active" ? "draft" : "active");
          setMessage(r.ok ? r.message : r.error);
          router.refresh();
        }),
    },
    { id: "dup", label: "Duplicate", icon: <Copy />, onSelect: () => startTransition(() => duplicateProduct(id)) },
  ];

  return (
    <>
      {message ? (
        <span role="status" className="text-sm text-mute">
          {message}
        </span>
      ) : null}
      <Menu
        label="Product actions"
        triggerLabel="More product actions"
        trigger={<MoreHorizontal aria-hidden className="size-4.5" />}
        triggerClassName={buttonClassName({ variant: "secondary", className: "w-11 px-0" })}
        entries={entries}
        align="end"
        disabled={pending}
      />
    </>
  );
}

const MODES = [
  { value: "add", label: "Add" },
  { value: "remove", label: "Remove" },
  { value: "set", label: "Set to" },
] as const;

/** Current stock with an "Adjust stock" dialog (reason required, logged). */
export function StockPanel({ id, stock, lowStockAt }: { id: string; stock: number; lowStockAt: number }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"add" | "remove" | "set">("add");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState<InventoryReason>("received");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const state = stockState({ stock, lowStockAt });

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const n = Number(qty);
  const valid = qty !== "" && Number.isInteger(n) && n >= 0;
  const after = !valid ? null : mode === "add" ? stock + n : mode === "remove" ? stock - n : n;

  // The dialog sits inside the product <form>: Enter saves the adjustment, not the product.
  const onEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (valid && (after ?? 0) >= 0 && !pending) save();
  };

  const save = () =>
    startTransition(async () => {
      setError(null);
      const r = await adjustStock(id, { mode, qty: n, reason, note });
      if (!r.ok) return setError(r.error);
      setOpen(false);
      setQty("");
      setNote("");
      router.refresh();
    });

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-row bg-paper px-4 py-3">
      <div>
        <p className="text-xs text-mute">In stock</p>
        <p className="flex items-center gap-2">
          <span className="font-display text-stat font-semibold">{stock.toLocaleString("en-US")}</span>
          {state !== "ok" ? <Pill tone="red">{state === "out" ? "Out of stock" : "Low stock"}</Pill> : null}
        </p>
      </div>
      <Button variant="secondary" icon={<PackagePlus aria-hidden />} onClick={() => setOpen(true)}>
        Adjust stock
      </Button>

      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        aria-labelledby="adjust-title"
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-card border border-line bg-card p-6 text-ink shadow-pop backdrop:bg-ink/40"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="adjust-title" className="font-display text-title font-semibold tracking-display">
              Adjust stock
            </h2>
            <p className="mt-1 text-sm text-mute">Now {stock}. The change is saved in the history with your name.</p>
          </div>
          <IconButton label="Close" icon={<X />} tone="ghost" size="sm" onClick={() => setOpen(false)} />
        </div>
        <div className="mt-5 flex flex-col gap-4">
          <Segmented aria-label="Adjustment" variant="light" value={mode} onValueChange={setMode} options={MODES.map((m) => ({ ...m }))} />
          <Field
            label={mode === "set" ? "New stock count" : "Quantity"}
            inputMode="numeric"
            mono
            value={qty}
            onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))}
            onKeyDown={onEnter}
            hint={after !== null ? `Stock after: ${after}` : undefined}
            error={after !== null && after < 0 ? "That’s more than you have." : undefined}
          />
          <Select<InventoryReason>
            label="Reason"
            value={reason}
            onValueChange={setReason}
            options={(["received", "correction", "damaged", "returned"] as const).map((r) => ({ value: r, label: REASON_LABELS[r] }))}
          />
          <Field label="Note (optional)" value={note} maxLength={300} placeholder="e.g. Supplier invoice #221" onChange={(e) => setNote(e.target.value)} onKeyDown={onEnter} />
          {error ? <p className="text-sm text-red">{error}</p> : null}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending || !valid || (after ?? 0) < 0}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </div>
      </dialog>
    </div>
  );
}
