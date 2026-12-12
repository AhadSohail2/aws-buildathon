import type { ReactNode } from "react";
import { cx } from "../lib/cx";

export type PillTone = "neutral" | "green" | "blue" | "gold" | "red" | "ink" | "new" | "onDark" | "onStore";

const tones: Record<PillTone, { pill: string; dot: string }> = {
  neutral: { pill: "bg-sand text-ink", dot: "bg-mute" },
  green: { pill: "bg-green-soft text-green", dot: "bg-green" },
  blue: { pill: "bg-blue-soft text-blue", dot: "bg-blue" },
  gold: { pill: "bg-gold-soft text-ink dark:text-gold", dot: "bg-gold" },
  red: { pill: "bg-red-soft text-red", dot: "bg-red" },
  ink: { pill: "bg-brand text-brand-fg", dot: "bg-gold" },
  new: { pill: "bg-gold text-ink dark:text-brand-fg", dot: "bg-brand" },
  /** Status chip on inverse / brand-filled surfaces. */
  onDark: { pill: "bg-on-inverse/15 text-on-inverse/85", dot: "bg-gold" },
  /** Chip on the merchant colour (storefront headers). */
  onStore: { pill: "bg-store-on-primary/15 text-store-on-primary", dot: "bg-store-accent" },
};

export interface PillProps {
  tone?: PillTone;
  /** Show the leading status dot. */
  dot?: boolean;
  /** Replaces the dot with an icon. */
  icon?: ReactNode;
  size?: "sm" | "md";
  className?: string;
  children: ReactNode;
}

export function Pill({ tone = "neutral", dot = true, icon, size = "sm", className, children }: PillProps) {
  const t = tones[tone];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-pill font-semibold whitespace-nowrap",
        "[&_svg]:size-3.5 [&_svg]:stroke-2",
        size === "sm" ? "h-5.5 px-2.5 text-xs" : "h-7 px-3 text-sm",
        t.pill,
        className,
      )}
    >
      {icon ?? (dot && <span aria-hidden className={cx("size-1.5 shrink-0 rounded-full", t.dot)} />)}
      {children}
    </span>
  );
}

/** Small count / "NEW" badge, e.g. in the sidebar. */
export function Badge({ tone = "count", children }: { tone?: "count" | "new"; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex h-5 min-w-6 items-center justify-center rounded-pill px-2 text-2xs font-bold",
        tone === "new" ? "bg-gold text-ink dark:text-brand-fg" : "bg-red text-card",
      )}
    >
      {children}
    </span>
  );
}
