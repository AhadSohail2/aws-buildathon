"use client";

import { Button, IconButton, Pill } from "@crackastore/ui";
import { Check, Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { retryDomainSetup, verifyDomain } from "@/lib/admin/actions";
import type { DomainView } from "@/lib/data/types";

type Row = DomainView & { checkedLabel?: string };

export function DomainPanel({ domains }: { domains: Row[] }) {
  return (
    <div className="mt-4 flex flex-col gap-4">
      {domains.map((d) =>
        d.status === "live" ? (
          <div key={d.host} className="flex items-center justify-between gap-3 rounded-row bg-paper px-4 py-3.5">
            <span className="truncate font-mono text-sm">{d.host}</span>
            <Pill tone="green">Live</Pill>
          </div>
        ) : d.kind === "platform" ? (
          <PlatformSetup key={d.host} domain={d} />
        ) : (
          <PendingDomain key={d.host} domain={d} />
        ),
      )}
    </div>
  );
}

/** The free address is being connected (Vercel + DNS); owners can retry a failure. */
function PlatformSetup({ domain }: { domain: Row }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState(domain.setupError ?? null);
  const retry = () =>
    startTransition(async () => {
      const r = await retryDomainSetup(domain.host);
      if (r.ok) router.refresh();
      else setError(r.error ?? "Setup failed");
    });

  return (
    <div className="rounded-row border border-gold bg-gold-wash p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="truncate font-mono text-md font-medium">{domain.host}</span>
        <Pill tone="gold">Setting up</Pill>
      </div>
      <p className="mt-2 text-sm text-mute">
        We connect your free address for you (hosting and DNS). It usually works within a few minutes.
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className={error ? "text-xs text-red" : "text-xs text-mute"} role={error ? "alert" : undefined} aria-live="polite">
          {busy ? "Setting up…" : error ? `Last try failed: ${error}` : "Waiting for setup"}
        </p>
        <Button size="sm" disabled={busy} onClick={retry}>
          Try again
        </Button>
      </div>
    </div>
  );
}

function PendingDomain({ domain }: { domain: Row }) {
  const [copied, setCopied] = useState(false);
  const router = useRouter();
  const [checking, startTransition] = useTransition();
  const [result, setResult] = useState<string | null>(null);
  const verify = () =>
    startTransition(async () => {
      const r = await verifyDomain(domain.host);
      if (r.status === "live") router.refresh();
      else setResult(r.found.length ? `Found ${r.found.join(", ")}, not ours yet` : "No CNAME record found yet");
    });
  const record = domain.record;

  const copy = async () => {
    if (!record) return;
    try {
      await navigator.clipboard.writeText(record.value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-row border border-gold bg-gold-wash p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="truncate font-mono text-md font-medium">{domain.host}</span>
        <Pill tone="gold">Waiting for DNS</Pill>
      </div>
      <p className="mt-2 text-sm text-mute">Add this record where you bought the domain:</p>
      {record ? (
        <div className="mt-3 flex items-center gap-3 rounded-input border border-line bg-card px-3.5 py-2.5 font-mono text-sm">
          <span className="text-blue">{record.type}</span>
          <span>{record.name}</span>
          <span className="flex-1 truncate">{record.value}</span>
          <IconButton
            label={copied ? "Copied" : "Copy record value"}
            tone="ghost"
            size="sm"
            icon={copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            onClick={copy}
          />
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-mute" aria-live="polite">
          {checking ? "Checking DNS…" : result ?? `${domain.checkedLabel ?? "Not checked yet"} · usually done in 10 min`}
        </p>
        <Button size="sm" disabled={checking} onClick={verify}>
          Verify now
        </Button>
      </div>
    </div>
  );
}
