"use client";

import { Check, Minus } from "lucide-react";
import { useEffect, useRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { cx } from "../lib/cx";

export type CheckboxProps = Omit<ComponentPropsWithoutRef<"input">, "type"> & {
  /** "Some selected" state for bulk-select headers. */
  indeterminate?: boolean;
  /** Red outline (e.g. a row that needs a fix before it can be selected). */
  invalid?: boolean;
  label?: ReactNode;
};

export function Checkbox({ indeterminate = false, invalid, label, className, ...input }: CheckboxProps) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);

  const box = (
    <span className="relative inline-flex size-4.5 shrink-0">
      <input
        ref={ref}
        type="checkbox"
        aria-invalid={invalid || undefined}
        className={cx(
          "peer size-4.5 cursor-pointer appearance-none rounded-badge border bg-card",
          "checked:border-brand checked:bg-brand indeterminate:border-brand indeterminate:bg-brand",
          "disabled:cursor-not-allowed disabled:opacity-50",
          invalid ? "border-red" : "border-line",
        )}
        {...input}
      />
      <Check
        aria-hidden
        className="pointer-events-none absolute inset-0.5 hidden size-3.5 stroke-3 text-gold peer-checked:block peer-indeterminate:hidden"
      />
      <Minus
        aria-hidden
        className="pointer-events-none absolute inset-0.5 hidden size-3.5 stroke-3 text-gold peer-indeterminate:block"
      />
    </span>
  );

  if (!label) return <span className={cx("inline-flex", className)}>{box}</span>;
  return (
    <label className={cx("inline-flex cursor-pointer items-center gap-2.5 text-sm text-ink", className)}>
      {box}
      {label}
    </label>
  );
}
