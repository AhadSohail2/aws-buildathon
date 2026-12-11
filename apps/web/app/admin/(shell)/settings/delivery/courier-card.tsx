"use client";

import { Button, COURIERS, Card, CourierBadge, Field, Pill, Toggle } from "@crackastore/ui";
import { Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { connectCourier, setAutoBook, testCourier, updateCourierDetail } from "@/lib/admin/actions";
import type { CourierAccountView } from "@/lib/data/types";

/**
 * One courier's credentials. The browser only ever sees the masked key;
 * a new key is sent to the server once and stored encrypted (AES-GCM).
 */
export function CourierCard({ account, syncedLabel }: { account: CourierAccountView; syncedLabel: string }) {
  const { name } = COURIERS[account.courier];
  const router = useRouter();
  const [autoBook, setAuto] = useState(account.autoBook);
  const [test, setTest] = useState<"idle" | "ok" | "failed">("idle");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const runTest = () =>
    startTransition(async () => {
      const { ok } = await testCourier(account.courier);
      setTest(ok ? "ok" : "failed");
    });

  const connect = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await connectCourier(account.courier, String(data.get("apiKey") ?? ""), String(data.get("account") ?? ""));
      if (!res.ok) setError(res.error ?? "Could not connect.");
      else {
        setError(null);
        router.refresh();
      }
    });
  };

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <CourierBadge courier={account.courier} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-title font-semibold tracking-display">{name}</h2>
          <p className="text-xs text-mute">{syncedLabel}</p>
        </div>
        {account.connected ? <Pill tone="green">Connected</Pill> : <Pill tone="neutral">Setup needed</Pill>}
      </div>

      {account.connected ? (
        <>
          <Field label={account.keyLabel} mono readOnly value={account.maskedKey ?? ""} suffix={<Lock aria-label="Stored encrypted" />} />
          <Field
            label={account.secondField.label}
            mono={account.secondField.mono}
            defaultValue={account.secondField.value}
            onBlur={(e) => {
              const value = e.target.value;
              if (value !== (account.secondField.value ?? "")) startTransition(() => updateCourierDetail(account.courier, value));
            }}
          />
          <Toggle
            label="Book parcels automatically when I confirm an order"
            checked={autoBook}
            onCheckedChange={(on) => {
              setAuto(on);
              startTransition(() => setAutoBook(account.courier, on));
            }}
          />
          <div aria-live="polite" className="mt-auto">
            <Button variant="secondary" fullWidth onClick={runTest} disabled={pending}>
              {pending ? "Testing…" : test === "ok" ? "Connection works ✓" : test === "failed" ? "Connection failed, re-enter key" : "Test connection"}
            </Button>
          </div>
        </>
      ) : (
        <form className="flex flex-1 flex-col gap-4" onSubmit={connect}>
          {error ? (
            <p role="alert" className="rounded-row bg-red-wash px-3 py-2 text-sm text-red">
              {error}
            </p>
          ) : null}
          <Field label={account.keyLabel} name="apiKey" type="password" autoComplete="off" placeholder={`Paste your ${name} API key`} required />
          <Field label={account.secondField.label} name="account" placeholder={account.secondField.placeholder} />
          <Button type="submit" fullWidth className="mt-auto" disabled={pending}>
            {pending ? "Checking key…" : `Connect ${name}`}
          </Button>
        </form>
      )}
    </Card>
  );
}
