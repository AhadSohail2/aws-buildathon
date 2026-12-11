import type { ReactNode } from "react";
import { cx } from "../lib/cx";
import { Card } from "./Card";

export interface StatCardProps {
  label: ReactNode;
  /** Usually a number or <Money variant="inherit" />; rendered in Fraunces. */
  value: ReactNode;
  /** Below the value: a <Pill> or short muted text. */
  sub?: ReactNode;
  /** Right-aligned extra, e.g. a mini bar chart on the hero card. */
  aside?: ReactNode;
  /** hero: ink card with gold label. danger: red wash for disputed money. */
  variant?: "default" | "hero" | "danger";
  className?: string;
}

export function StatCard({ label, value, sub, aside, variant = "default", className }: StatCardProps) {
  return (
    <Card
      variant={variant === "hero" ? "dark" : variant === "danger" ? "dangerWash" : "default"}
      padding="md"
      className={cx("flex min-h-36 flex-col", className)}
    >
      <p
        className={cx(
          "text-sm",
          variant === "hero" ? "text-gold" : variant === "danger" ? "text-red" : "text-mute",
        )}
      >
        {label}
      </p>
      <p
        className={cx(
          "mt-1.5 font-display text-stat font-semibold tracking-display-lg tabular-nums",
          variant === "danger" && "text-red",
        )}
      >
        {value}
      </p>
      {sub || aside ? (
        <div className="mt-auto flex items-end justify-between gap-3 pt-3">
          <div className={cx("text-xs", variant === "hero" ? "text-paper/75" : "text-mute")}>{sub}</div>
          {aside}
        </div>
      ) : null}
    </Card>
  );
}
