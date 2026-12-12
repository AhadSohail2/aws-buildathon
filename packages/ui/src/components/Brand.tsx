import type { ReactNode } from "react";
import { cx } from "../lib/cx";

/** "CrackAStore." wordmark with the aqua brand dot. */
export function Logo({ onDark = false, size = "md", className }: { onDark?: boolean; size?: "md" | "lg"; className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex items-baseline font-display font-black tracking-display",
        size === "md" ? "text-title" : "text-hero",
        onDark ? "text-on-inverse" : "text-ink",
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

export type AvatarTone = "gold" | "ink" | "red" | "store" | "brand";

/** Letter tile: store switcher (rounded square) or customer (circle). */
export function Avatar({
  children,
  tone = "brand",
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
        "inline-flex shrink-0 items-center justify-center font-sans font-bold",
        tone === "gold" && "bg-gold text-ink dark:text-brand-fg",
        tone === "ink" && "bg-ink-2 text-gold",
        tone === "brand" && "bg-brand text-brand-fg",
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

/** Small uppercase label above page titles. */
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
        "text-xs font-bold tracking-label uppercase",
        tone === "mute" && "text-mute",
        tone === "onDark" && "text-brand-fg/70",
        tone === "gold" && "text-gold",
        className,
      )}
    >
      {children}
    </p>
  );
}

/** Admin page heading: eyebrow, bold sans title, actions on the end side. */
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
    <header className={cx("mb-7 flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
        <h1 className="mt-1.5 font-sans text-hero font-bold tracking-tight text-ink">{title}</h1>
        {children ? <div className="mt-3 flex flex-wrap gap-2">{children}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2.5">{actions}</div> : null}
    </header>
  );
}
