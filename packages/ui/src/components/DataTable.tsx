import type { CSSProperties, ReactNode } from "react";
import { cx } from "../lib/cx";

/**
 * Column helpers. A table declares its columns once; every header and row
 * reuses them through the --cols variable.
 *
 *   columns(col.fixed(40), col.fill(), col.fixed(120), col.fixed(96))
 */
export const col = {
  /** Fixed pixel width. */
  fixed: (px: number) => `${px}px`,
  /** Take the remaining space (can shrink to 0 and truncate). */
  fill: (weight = 1) => `minmax(0,${weight}fr)`,
  /** Fit content. */
  auto: () => "auto",
};

export function columns(...widths: string[]): string {
  return widths.join(" ");
}

export interface DataTableProps {
  /** Accessible table name. */
  label: string;
  columns: string;
  children: ReactNode;
  className?: string;
}

/** Grid-based table with real table semantics for screen readers. */
export function DataTable({ label, columns: cols, children, className }: DataTableProps) {
  return (
    <div
      role="table"
      aria-label={label}
      className={cx("flex flex-col gap-1", className)}
      style={{ "--cols": cols } as CSSProperties}
    >
      {children}
    </div>
  );
}

export function DataRowGroup({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div role="rowgroup" className={cx("flex flex-col gap-1", className)}>
      {children}
    </div>
  );
}

const grid = "grid grid-cols-(--cols) items-center gap-x-3 px-3";

export function DataHeader({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div role="rowgroup">
      <div
        role="row"
        className={cx(grid, "pb-1 text-2xs font-semibold tracking-label text-mute uppercase", className)}
      >
        {children}
      </div>
    </div>
  );
}

export type DataRowState = "default" | "selected" | "error";

export function DataRow({
  state = "default",
  divided,
  children,
  className,
}: {
  state?: DataRowState;
  /** Hairline between rows instead of row backgrounds (dashboard lists). */
  divided?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="row"
      aria-selected={state === "selected" ? true : undefined}
      className={cx(
        grid,
        "min-h-14 rounded-row py-2.5 text-sm transition-colors",
        state === "selected" && "bg-gold-wash",
        state === "error" && "bg-red-wash",
        state === "default" && !divided && "hover:bg-paper/60",
        divided && "rounded-none border-b border-line last:border-b-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function DataCell({
  header,
  align = "start",
  mono,
  muted,
  children,
  className,
}: {
  /** Render as a column header (inside DataHeader). */
  header?: boolean;
  align?: "start" | "end" | "center";
  /** JetBrains Mono for IDs, weights, amounts. */
  mono?: boolean;
  muted?: boolean;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={header ? "columnheader" : "cell"}
      className={cx(
        "min-w-0",
        align === "end" && "text-end justify-self-end",
        align === "center" && "text-center justify-self-center",
        mono && "font-mono",
        muted && "text-mute",
        className,
      )}
    >
      {children}
    </div>
  );
}
