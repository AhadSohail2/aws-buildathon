"use client";

import { Button, Field } from "@crackastore/ui";
import { Link2, RefreshCw, Unplug } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  checkConnection,
  connectWhatsApp,
  disconnectWhatsApp,
  newQrCode,
  saveAdminPhone,
  type WhatsAppResult,
} from "@/lib/admin/whatsapp-actions";

function useAction() {
  const router = useRouter();
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<WhatsAppResult>) =>
    startTransition(async () => {
      const r = await fn();
      setNote(r.ok ? (r.message ? { text: r.message } : null) : { text: r.error, error: true });
      router.refresh();
    });
  const message = note ? (
    <p role={note.error ? "alert" : "status"} className={note.error ? "text-sm text-red" : "text-sm text-green"}>
      {note.text}
    </p>
  ) : null;
  return { run, pending, message };
}

/** First connection: the owner's phone, then create the instance and show the QR. */
export function ConnectForm() {
  const { run, pending, message } = useAction();
  const [phone, setPhone] = useState("");
  return (
    <form
      className="mx-auto flex w-full max-w-sm flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => connectWhatsApp(phone));
      }}
    >
      <Field
        label="Your phone (admin)"
        hint="With country code. Messages from this number are treated as you: approvals and admin commands."
        type="tel"
        inputMode="tel"
        placeholder="923001234567"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        required
      />
      <Button type="submit" variant="whatsapp" icon={<Link2 aria-hidden />} disabled={pending} fullWidth>
        {pending ? "Connecting…" : "Connect WhatsApp"}
      </Button>
      {message}
    </form>
  );
}

/** Admin number editor — sits below the connection divider. */
export function AdminPhoneForm({ current }: { current: string }) {
  const { run, pending, message } = useAction();
  const [phone, setPhone] = useState(current);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveAdminPhone(phone));
      }}
    >
      <Field
        label="Admin phone"
        hint="Your own number, not the store's. Approvals and admin commands are accepted only from it."
        type="tel"
        inputMode="tel"
        placeholder="923001234567"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        required
      />
      <div>
        <Button type="submit" variant="secondary" size="sm" disabled={pending || phone === current}>
          Save admin phone
        </Button>
      </div>
      {message}
    </form>
  );
}

/** Connect (green) or Disconnect (red) — centered, width fits the label. */
export function ConnectionToggle({ connected }: { connected: boolean }) {
  const { run, pending, message } = useAction();
  return (
    <div className="flex flex-col items-center gap-2">
      {connected ? (
        <Button
          variant="danger"
          icon={<Unplug aria-hidden />}
          disabled={pending}
          onClick={() => run(disconnectWhatsApp)}
        >
          {pending ? "Disconnecting…" : "Disconnect"}
        </Button>
      ) : (
        <Button
          variant="whatsapp"
          icon={<Link2 aria-hidden />}
          disabled={pending}
          onClick={() => run(newQrCode)}
        >
          {pending ? "Connecting…" : "Connect WhatsApp"}
        </Button>
      )}
      {message ? <div className="text-center">{message}</div> : null}
    </div>
  );
}

/** Small helpers while a QR is on screen (inside the connect card). */
export function QrScanActions() {
  const { run, pending, message } = useAction();
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex flex-wrap justify-center gap-2">
        <Button size="sm" variant="secondary" icon={<RefreshCw aria-hidden />} disabled={pending} onClick={() => run(newQrCode)}>
          New QR code
        </Button>
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(checkConnection)}>
          I scanned it
        </Button>
      </div>
      {message}
    </div>
  );
}

/**
 * While a QR is waiting to be scanned, ask Evolution for the connection
 * state every few seconds (one request at a time) so the page flips to
 * "Connected" on its own.
 */
export function LiveConnection({ active }: { active: boolean }) {
  const router = useRouter();
  const [checking, startCheck] = useTransition();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!active || checking) return;
    const t = setTimeout(() => {
      if (document.visibilityState === "visible") {
        startCheck(async () => {
          await checkConnection();
          router.refresh();
        });
      }
      setTick((n) => n + 1);
    }, 4000);
    return () => clearTimeout(t);
  }, [active, checking, tick, router]);
  if (!active) return null;
  return (
    <p className="flex items-center gap-2 text-xs text-mute">
      <span className="size-2 animate-pulse rounded-full bg-gold" aria-hidden />
      Checking the connection every few seconds…
    </p>
  );
}
