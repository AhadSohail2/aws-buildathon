"use client";

import { Button } from "@crackastore/ui";
import { Check, Link2 } from "lucide-react";
import { useState } from "react";

/** Copy the public store URL to the clipboard. */
export function CopyStoreLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      icon={copied ? <Check aria-hidden /> : <Link2 aria-hidden />}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? "Copied" : "Copy store link"}
    </Button>
  );
}
