"use client";

import { Button, Field, IconButton, cx } from "@crackastore/ui";
import { Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createOrderLabel, deleteOrderLabel } from "@/lib/admin/order-actions";
import { LABEL_COLORS, type LabelColor, type OrderLabel, type OrderLabelSummary } from "@/lib/data/types";
import { LABEL_COLOR_NAMES, LABEL_SWATCH, LabelPill } from "./order-label";

/** Create and delete order labels. */
export function LabelManager({
  open,
  labels,
  onClose,
  onCreated,
}: {
  open: boolean;
  labels: OrderLabelSummary[];
  onClose: () => void;
  /** E.g. apply the new label straight away. */
  onCreated?: (label: OrderLabel) => void;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState<LabelColor>("gold");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const create = () =>
    startTransition(async () => {
      setError(null);
      const r = await createOrderLabel(name, color);
      if (!r.ok) return setError(r.error);
      setName("");
      onCreated?.(r.label);
      router.refresh();
    });

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="labels-title"
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-card border border-line bg-card p-6 text-ink shadow-pop backdrop:bg-ink/40"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="labels-title" className="font-display text-title font-semibold tracking-display">
            Order labels
          </h2>
          <p className="mt-1 text-sm text-mute">Tag orders (“VIP”, “Gift wrap”, “Call first”) and filter the list by them.</p>
        </div>
        <IconButton label="Close" icon={<X />} tone="ghost" size="sm" onClick={onClose} />
      </div>

      <form
        className="mt-5 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
      >
        <Field label="New label" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="e.g. VIP customer" error={error ?? undefined} />
        <fieldset>
          <legend className="text-sm font-medium">Colour</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {LABEL_COLORS.map((c) => (
              <label key={c} className="cursor-pointer" title={LABEL_COLOR_NAMES[c]}>
                <input type="radio" name="label-color" value={c} checked={color === c} onChange={() => setColor(c)} className="peer sr-only" />
                <span
                  className={cx(
                    "block size-7 rounded-full ring-offset-2 ring-offset-card peer-checked:ring-2 peer-checked:ring-ink peer-focus-visible:outline-2 peer-focus-visible:outline-focus",
                    LABEL_SWATCH[c],
                  )}
                />
                <span className="sr-only">{LABEL_COLOR_NAMES[c]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex items-center justify-between gap-3">
          {name.trim() ? <LabelPill label={{ name: name.trim(), color }} /> : <span />}
          <Button type="submit" disabled={pending || !name.trim()}>
            {pending ? "Saving…" : "Add label"}
          </Button>
        </div>
      </form>

      <div className="mt-6 border-t border-line pt-4">
        {labels.length ? (
          <ul className="flex flex-col gap-1">
            {labels.map((l) => (
              <li key={l.id} className="flex min-h-10 items-center gap-3">
                <LabelPill label={l} />
                <span className="flex-1 text-xs text-mute">
                  {l.count} order{l.count === 1 ? "" : "s"}
                </span>
                {confirmDelete === l.id ? (
                  <span className="flex items-center gap-2">
                    <span className="text-xs">Delete everywhere?</span>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          await deleteOrderLabel(l.id);
                          setConfirmDelete(null);
                          router.refresh();
                        })
                      }
                    >
                      Delete
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setConfirmDelete(null)}>
                      Keep
                    </Button>
                  </span>
                ) : (
                  <IconButton label={`Delete label ${l.name}`} icon={<Trash2 />} tone="ghost" size="sm" onClick={() => setConfirmDelete(l.id)} />
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-mute">No labels yet.</p>
        )}
      </div>
    </dialog>
  );
}
