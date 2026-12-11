"use client";

import { Button, Field } from "@crackastore/ui";
import { useEffect, useId, useRef, useState } from "react";

/** Ask for one short value (a tag, a collection name) in a modal. Give it a new `key` to reset. */
export function PromptDialog({
  open,
  title,
  description,
  label,
  confirmLabel,
  initial = "",
  suggestions = [],
  allowEmpty,
  pending,
  onSubmit,
  onClose,
}: {
  open: boolean;
  title: string;
  description?: string;
  label: string;
  confirmLabel: string;
  initial?: string;
  /** Quick picks shown under the field (existing collections, tags). */
  suggestions?: string[];
  allowEmpty?: boolean;
  pending?: boolean;
  onSubmit: (value: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [value, setValue] = useState(initial);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby={`${id}-title`}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-card border border-line bg-card p-6 text-ink shadow-pop backdrop:bg-ink/40"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim() || allowEmpty) onSubmit(value.trim());
        }}
      >
        <h2 id={`${id}-title`} className="font-display text-title font-semibold tracking-display">
          {title}
        </h2>
        {description ? <p className="mt-1 text-sm text-mute">{description}</p> : null}
        <Field className="mt-4" label={label} value={value} maxLength={80} autoFocus onChange={(e) => setValue(e.target.value)} />
        {suggestions.length ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {suggestions.slice(0, 12).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setValue(s)}
                className="rounded-pill bg-paper px-3 py-1 text-xs ring-1 ring-line hover:bg-sand"
              >
                {s}
              </button>
            ))}
          </div>
        ) : null}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending || (!value.trim() && !allowEmpty)}>
            {pending ? "Saving…" : confirmLabel}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
