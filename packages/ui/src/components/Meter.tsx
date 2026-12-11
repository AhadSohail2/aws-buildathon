import { cx } from "../lib/cx";

export type MeterTone = "gold" | "green" | "red" | "blue" | "store";

const fills: Record<MeterTone, string> = {
  gold: "bg-gold",
  green: "bg-green",
  red: "bg-red",
  blue: "bg-blue",
  store: "bg-store-primary",
};

export interface MeterProps {
  value: number;
  max: number;
  tone?: MeterTone;
  /** Use on ink surfaces (plan meter, scanner). */
  onDark?: boolean;
  size?: "sm" | "md";
  label: string;
  /** Human-readable value for screen readers, e.g. "8 in stock". */
  valueText?: string;
  className?: string;
}

/** Thin progress track: stock levels, plan usage, free-delivery progress. */
export function Meter({ value, max, tone = "green", onDark, size = "sm", label, valueText, className }: MeterProps) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      className={cx(
        "overflow-hidden rounded-pill",
        size === "sm" ? "h-1.5" : "h-2",
        onDark ? "bg-paper/15" : "bg-sand",
        className,
      )}
    >
      {/* Width is data, not design: the only inline style. */}
      <div className={cx("h-full rounded-pill", fills[tone])} style={{ width: `${pct}%`, minWidth: value > 0 ? 4 : 0 }} />
    </div>
  );
}
