import { Pill, cx } from "@crackastore/ui";
import type { ReactNode } from "react";
import { statusLabel, statusTone } from "@/lib/dashboard";
import { formatRs } from "@/lib/supply/money";

export function Status({ status }: { status: string }) {
  return <Pill tone={statusTone(status)}>{statusLabel(status)}</Pill>;
}

export function DemoTag() {
  return (
    <Pill tone="gold" dot={false} size="sm">
      Demo
    </Pill>
  );
}

/** Paisa → "Rs 1,234". */
export function Rs({ paisa, className }: { paisa: number | null | undefined; className?: string }) {
  if (paisa == null) return <span className={cx("text-mute", className)}>—</span>;
  return <span className={cx("font-mono tabular-nums whitespace-nowrap", className)}>{formatRs(paisa)}</span>;
}

/** Horizontal scroll on small screens so tables stay readable on phones. */
export function TableScroll({ children, minWidth = 720 }: { children: ReactNode; minWidth?: number }) {
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <div style={{ minWidth }}>{children}</div>
    </div>
  );
}

const URDU = /[؀-ۿ]/;
/** Supplier text: Urdu script is shown right to left. */
export function Said({ text, className }: { text: string; className?: string }) {
  return <span className={cx(URDU.test(text) && "urdu-text", "whitespace-pre-wrap", className)}>{text}</span>;
}

export function Section({ title, actions, children, className }: { title: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("mt-8", className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold text-ink">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}
