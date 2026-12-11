"use client";

import { useState } from "react";

export function CopyBox({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <p className="mb-1 text-xs font-semibold tracking-label text-mute uppercase">{label}</p>
      <div className="flex items-center gap-2 rounded-input border border-line bg-field px-3 py-2">
        <code className="min-w-0 flex-1 overflow-x-auto font-mono text-sm whitespace-nowrap">{value}</code>
        <button
          type="button"
          className="shrink-0 rounded-pill px-2.5 py-1 text-xs ring-1 ring-line hover:bg-paper"
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
