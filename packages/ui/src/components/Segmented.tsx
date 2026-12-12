"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "../lib/cx";

export interface SegmentedOption<V extends string = string> {
  value: V;
  label: ReactNode;
  /** Optional count shown after the label, e.g. "Active 41". */
  count?: number;
  icon?: ReactNode;
}

export interface SegmentedProps<V extends string = string> {
  options: SegmentedOption<V>[];
  value?: V;
  defaultValue?: V;
  onValueChange?: (value: V) => void;
  /** dark: ink selected pill (filter tabs). light: card selected pill (settings panel). onDark: gold on ink bars. */
  variant?: "dark" | "light" | "onDark";
  size?: "sm" | "md";
  "aria-label": string;
  fullWidth?: boolean;
  className?: string;
}

/** Single choice from a few options. Radio-group semantics with arrow-key navigation. */
export function Segmented<V extends string = string>({
  options,
  value,
  defaultValue,
  onValueChange,
  variant = "dark",
  size = "md",
  fullWidth,
  className,
  ...aria
}: SegmentedProps<V>) {
  const [inner, setInner] = useState<V | undefined>(defaultValue ?? options[0]?.value);
  const current = value ?? inner;
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const select = (v: V) => {
    if (value === undefined) setInner(v);
    onValueChange?.(v);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const next = { ArrowRight: rtl ? -1 : 1, ArrowDown: 1, ArrowLeft: rtl ? 1 : -1, ArrowUp: -1 }[e.key];
    let target: number | undefined;
    if (next !== undefined) target = (index + next + options.length) % options.length;
    if (e.key === "Home") target = 0;
    if (e.key === "End") target = options.length - 1;
    if (target === undefined) return;
    e.preventDefault();
    const opt = options[target];
    if (!opt) return;
    select(opt.value);
    refs.current[target]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={aria["aria-label"]}
      className={cx(
        "inline-flex items-center gap-0.5 rounded-pill p-1",
        variant === "dark" && "bg-sand/60",
        variant === "light" && "border border-line bg-paper",
        variant === "onDark" && "bg-on-inverse/10",
        fullWidth && "flex w-full",
        className,
      )}
    >
      {options.map((opt, i) => {
        const selected = opt.value === current;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => select(opt.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cx(
              "inline-flex items-center justify-center gap-1.5 rounded-pill font-medium whitespace-nowrap transition",
              "[&_svg]:size-4 [&_svg]:stroke-[1.75]",
              size === "sm" ? "h-7 px-3 text-xs" : "h-9 px-4 text-sm",
              fullWidth && "flex-1",
              selected && variant === "dark" && "bg-brand text-brand-fg",
              selected && variant === "light" && "bg-card text-ink shadow-card",
              selected && variant === "onDark" && "bg-gold text-ink dark:text-brand-fg",
              !selected && (variant === "onDark" ? "text-on-inverse-mute hover:text-on-inverse" : "text-mute hover:text-ink"),
            )}
          >
            {opt.icon}
            {opt.label}
            {opt.count !== undefined ? <span className="tabular-nums">{opt.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
