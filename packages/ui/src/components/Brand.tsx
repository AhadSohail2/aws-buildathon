import type { ReactNode } from "react";
import { cx } from "../lib/cx";

/** "CrackAStore." wordmark with the marigold dot. */
export function Logo({ onDark = true, size = "md", className }: { onDark?: boolean; size?: "md" | "lg"; className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex items-baseline font-display font-semibold tracking-display",
        size === "md" ? "text-title" : "text-hero",
        onDark ? "text-paper" : "text-ink",
        className,
      )}
    >
      CrackAStore
      <span
        aria-hidden
        className={cx("ms-0.5 inline-block rounded-full bg-gold", size === "md" ? "size-1.5" : "size-3")}
      />
    </span>
  );
}

export type AvatarTone = "gold" | "ink" | "red" | "store";

/** Letter tile: store switcher (rounded square) or customer (circle). */
export function Avatar({
  children,
  tone = "gold",
  shape = "square",
  size = "md",
  className,
}: {
  children: ReactNode;
  tone?: AvatarTone;
  shape?: "square" | "circle";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cx(
        "inline-flex shrink-0 items-center justify-center font-display font-semibold",
        tone === "gold" && "bg-gold text-ink",
        tone === "ink" && "bg-ink text-gold",
        tone === "red" && "bg-red text-card",
        tone === "store" && "bg-store-primary text-store-on-primary",
        shape === "circle" ? "rounded-full" : "rounded-segment",
        size === "sm" && "size-7 text-md",
        size === "md" && "size-9 text-lg",
        size === "lg" && "size-11 text-title",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Small mono uppercase label above page titles: "CATALOG · 48 PRODUCTS". */
export function Eyebrow({
  tone = "mute",
  children,
  className,
}: {
  /** mute on light surfaces, onDark for ink cards, gold for highlighted labels. */
  tone?: "mute" | "onDark" | "gold";
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cx(
        "font-mono text-xs tracking-label uppercase",
        tone === "mute" && "text-mute",
        tone === "onDark" && "text-paper/60",
        tone === "gold" && "text-gold",
        className,
      )}
    >
      {children}
    </p>
  );
}

/** Admin page heading: eyebrow, big Fraunces title, actions on the end side. */
export function PageHeader({
  eyebrow,
  title,
  actions,
  children,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  actions?: ReactNode;
  /** Extra row below the title (e.g. status pills). */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cx("flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
        <h1 className="mt-1.5 font-display text-hero font-semibold tracking-display-lg text-ink">{title}</h1>
        {children ? <div className="mt-3 flex flex-wrap gap-2">{children}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2.5">{actions}</div> : null}
    </header>
  );
}
