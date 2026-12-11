import type { ReactNode } from "react";
import { cx } from "../lib/cx";

export type PillTone = "neutral" | "green" | "blue" | "gold" | "red" | "ink" | "new" | "onDark" | "onStore";

const tones: Record<PillTone, { pill: string; dot: string }> = {
  neutral: { pill: "bg-sand text-ink", dot: "bg-mute" },
  green: { pill: "bg-green-soft text-green", dot: "bg-green" },
  blue: { pill: "bg-blue-soft text-blue", dot: "bg-blue" },
  gold: { pill: "bg-gold-soft text-ink", dot: "bg-gold" },
  red: { pill: "bg-red-soft text-red", dot: "bg-red" },
  ink: { pill: "bg-ink text-paper", dot: "bg-gold" },
  new: { pill: "bg-gold text-ink", dot: "bg-ink" },
  /** Status chip inside an ink card. */
  onDark: { pill: "bg-ink-2 text-paper/80", dot: "bg-whatsapp" },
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
        "inline-flex items-center gap-1.5 rounded-pill font-medium whitespace-nowrap",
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
        tone === "new" ? "bg-gold text-ink" : "bg-ink-2 text-paper",
      )}
    >
      {children}
    </span>
  );
}
