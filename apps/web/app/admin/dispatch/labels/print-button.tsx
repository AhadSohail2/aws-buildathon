"use client";

import { Button } from "@crackastore/ui";
import { Printer } from "lucide-react";

export function PrintButton({ disabled }: { disabled?: boolean }) {
  return (
    <Button icon={<Printer aria-hidden />} disabled={disabled} onClick={() => window.print()}>
      Print labels
    </Button>
  );
}
