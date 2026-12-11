"use client";

import { Button, TextareaField, buttonClassName } from "@crackastore/ui";
import { Ban, CircleCheck, MessageCircle, Phone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PromptDialog } from "@/components/admin/prompt-dialog";
import { saveCustomerNote, setCustomerBlocked } from "@/lib/admin/customer-actions";

/** Header actions: WhatsApp, call, block/unblock. */
export function CustomerActions({ phone, name, blocked }: { phone: string; name: string; blocked: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const digits = phone.replace(/\D/g, "");

  const set = (next: boolean, reason?: string) =>
    startTransition(async () => {
      const r = await setCustomerBlocked(phone, next, reason);
      setMessage(r.ok ? { text: r.message } : { text: r.error, error: true });
      setAsking(false);
      router.refresh();
    });

  return (
    <>
      {message ? (
        <span role="status" className={message.error ? "text-sm text-red" : "text-sm text-mute"}>
          {message.text}
        </span>
      ) : null}
      {blocked ? (
        <Button variant="secondary" icon={<CircleCheck aria-hidden />} disabled={pending} onClick={() => set(false)}>
          Unblock
        </Button>
      ) : (
        <Button variant="secondary" icon={<Ban aria-hidden />} disabled={pending} onClick={() => setAsking(true)}>
          Block
        </Button>
      )}
      <a href={`tel:${phone.replace(/\s/g, "")}`} className={buttonClassName({ variant: "secondary" })}>
        <Phone aria-hidden />
        Call
      </a>
      <a href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer" className={buttonClassName({ variant: "primary" })}>
        <MessageCircle aria-hidden />
        WhatsApp
      </a>
      <PromptDialog
        key={asking ? "open" : "closed"}
        open={asking}
        title={`Block ${name}?`}
        description="They won’t be able to place cash on delivery orders with this number. Existing orders aren’t touched."
        label="Reason (only your team sees it)"
        confirmLabel="Block"
        allowEmpty
        suggestions={["Fake orders", "Refused at the door repeatedly", "Abusive to riders"]}
        pending={pending}
        onSubmit={(reason) => set(true, reason)}
        onClose={() => setAsking(false)}
      />
    </>
  );
}

/** Private note about the customer. */
export function CustomerNote({ phone, note }: { phone: string; note: string }) {
  const [value, setValue] = useState(note);
  const [saved, setSaved] = useState(note);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const r = await saveCustomerNote(phone, value);
          if (r.ok) setSaved(value);
          setStatus(r.ok ? "Saved" : r.error);
        });
      }}
    >
      <TextareaField
        label="Note"
        hideLabel
        rows={3}
        maxLength={1000}
        placeholder="e.g. Prefers evening delivery; ask for the gate guard."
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
        <Button type="submit" size="sm" variant="secondary" disabled={pending || value.trim() === saved.trim()}>
          {pending ? "Saving…" : "Save note"}
        </Button>
      </div>
    </form>
  );
}
