"use client";

import { Button, IconButton, Menu, TextareaField, buttonClassName, type MenuEntry } from "@crackastore/ui";
import { Check, Copy, Plus, Tags } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LabelManager } from "@/components/admin/label-manager";
import { LabelPill } from "@/components/admin/order-label";
import { saveOrderNote, setOrderLabel } from "@/lib/admin/order-actions";
import type { OrderLabel, OrderLabelSummary } from "@/lib/data/types";

/** Copy a value (tracking number, phone, link) with a short confirmation. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <IconButton
      label={done ? "Copied" : label}
      icon={done ? <Check /> : <Copy />}
      tone="ghost"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          // Clipboard blocked: nothing to do, the value is on screen.
        }
      }}
    />
  );
}

/** The order's labels, with a menu to add/remove and a way to make new ones. */
export function OrderLabels({ number, applied, labels }: { number: number; applied: OrderLabel[]; labels: OrderLabelSummary[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [managing, setManaging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (labelId: string, on: boolean) =>
    startTransition(async () => {
      const r = await setOrderLabel([number], labelId, on);
      setError(r.ok ? null : r.error);
      router.refresh();
    });

  const entries: MenuEntry[] = [
    ...labels.map((l): MenuEntry => {
      const on = applied.some((a) => a.id === l.id);
      return { id: l.id, label: <LabelPill label={l} />, checked: on, onSelect: () => toggle(l.id, !on) };
    }),
    ...(labels.length ? [{ kind: "separator", id: "sep" } as MenuEntry] : []),
    { id: "new", label: labels.length ? "Manage labels…" : "Create a label…", icon: <Tags />, onSelect: () => setManaging(true) },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2" aria-busy={pending || undefined}>
      {applied.map((l) => (
        <LabelPill key={l.id} label={l} />
      ))}
      <Menu
        label="Order labels"
        trigger={
          <>
            <Plus aria-hidden />
            {applied.length ? "Edit" : "Add label"}
          </>
        }
        triggerClassName={buttonClassName({ variant: "secondary", size: "sm" })}
        entries={entries}
        disabled={pending}
      />
      {error ? <p className="w-full text-xs text-red">{error}</p> : null}
      <LabelManager
        open={managing}
        labels={labels}
        onClose={() => setManaging(false)}
        onCreated={(l) => toggle(l.id, true)}
      />
    </div>
  );
}

/** Private note for the store team. */
export function OrderNote({ number, note }: { number: number; note: string }) {
  const [value, setValue] = useState(note);
  const [saved, setSaved] = useState(note);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = value.trim() !== saved.trim();

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const r = await saveOrderNote(number, value);
          if (r.ok) setSaved(value);
          setStatus(r.ok ? "Saved" : r.error);
        });
      }}
    >
      <TextareaField
        label="Internal note"
        hideLabel
        rows={3}
        maxLength={1000}
        placeholder="Only your team sees this, e.g. “Customer asked for evening delivery”."
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setStatus(null);
        }}
      />
      <div className="flex items-center justify-end gap-3">
        <span aria-live="polite" className="text-xs text-mute">
          {status}
        </span>
        <Button type="submit" size="sm" variant="secondary" disabled={pending || !dirty}>
          {pending ? "Saving…" : "Save note"}
        </Button>
      </div>
    </form>
  );
}
