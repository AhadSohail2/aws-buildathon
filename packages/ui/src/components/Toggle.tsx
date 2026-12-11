"use client";

import { useId, useState, type ReactNode } from "react";
import { cx } from "../lib/cx";

export interface ToggleProps {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  /** Visible label, rendered before the switch. */
  label?: ReactNode;
  /** Accessible name when there is no visible label. */
  "aria-label"?: string;
  disabled?: boolean;
  name?: string;
  className?: string;
}

/** On/off switch (role="switch"). Controlled or uncontrolled. */
export function Toggle({
  checked,
  defaultChecked = false,
  onCheckedChange,
  label,
  disabled,
  name,
  className,
  ...aria
}: ToggleProps) {
  const [inner, setInner] = useState(defaultChecked);
  const on = checked ?? inner;
  const labelId = useId();

  const flip = () => {
    if (disabled) return;
    if (checked === undefined) setInner(!on);
    onCheckedChange?.(!on);
  };

  const control = (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={label ? labelId : undefined}
      aria-label={label ? undefined : aria["aria-label"]}
      disabled={disabled}
      onClick={flip}
      className={cx(
        "relative inline-flex h-6 w-10 shrink-0 items-center rounded-pill transition-colors",
        "disabled:cursor-not-allowed disabled:opacity-50",
        on ? "bg-green" : "bg-sand",
      )}
    >
      <span
        aria-hidden
        className={cx(
          "size-4.5 rounded-full bg-card shadow-card transition-transform",
          on ? "translate-x-4.75 rtl:-translate-x-4.75" : "translate-x-0.75 rtl:-translate-x-0.75",
        )}
      />
      {name ? <input type="hidden" name={name} value={on ? "on" : "off"} /> : null}
    </button>
  );

  if (!label) return <span className={className}>{control}</span>;

  return (
    <div className={cx("flex items-center justify-between gap-4", className)}>
      <span id={labelId} className="text-sm text-ink">
        {label}
      </span>
      {control}
    </div>
  );
}
