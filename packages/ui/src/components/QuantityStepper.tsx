"use client";

import { Minus, Plus } from "lucide-react";
import { cx } from "../lib/cx";

export interface QuantityStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  /** What is being counted, for screen readers: "Kashmiri Wool Shawl quantity". */
  label: string;
  size?: "sm" | "md";
  className?: string;
}

/** − 1 + pill used on the product page and in the cart. */
export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max = 99,
  label,
  size = "md",
  className,
}: QuantityStepperProps) {
  const btn = cx(
    "inline-flex items-center justify-center rounded-full text-ink transition hover:bg-sand",
    "disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-4 [&_svg]:stroke-[1.75]",
    size === "sm" ? "size-7" : "size-10",
  );
  return (
    <div
      role="group"
      aria-label={label}
      className={cx(
        "inline-flex items-center rounded-pill border border-line bg-card",
        size === "sm" ? "h-8 px-0.5" : "h-13 px-1.5",
        className,
      )}
    >
      <button type="button" className={btn} aria-label="Decrease" disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Minus aria-hidden />
      </button>
      <output aria-live="polite" className={cx("text-center font-mono tabular-nums", size === "sm" ? "w-6 text-sm" : "w-8 text-md")}>
        {value}
      </output>
      <button type="button" className={btn} aria-label="Increase" disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus aria-hidden />
      </button>
    </div>
  );
}
