import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";
import { cx } from "../lib/cx";

export type CardVariant =
  | "default"
  | "dark"
  | "warning"
  | "danger"
  | "dangerWash"
  | "success"
  | "highlight";

const variants: Record<CardVariant, string> = {
  default: "border border-line bg-card text-ink shadow-card",
  /** Ink card: hero stats, rider card, scanner. */
  dark: "bg-ink text-paper shadow-card",
  /** Gold wash with gold outline: the current onboarding step, DNS pending. */
  warning: "border border-gold bg-gold-wash text-ink",
  /** Card with red outline: mismatch review. */
  danger: "border border-red bg-card text-ink shadow-card",
  /** Red wash with red outline: disputed money. */
  dangerWash: "border border-red bg-red-wash text-ink",
  /** Soft green note: low return risk, "fast" hints. */
  success: "bg-green-soft text-green",
  /** Soft gold panel without border: needs attention, tips. */
  highlight: "bg-gold-soft text-ink",
};

const paddings = { none: "", sm: "p-4", md: "p-5", lg: "p-6" } as const;

type CardProps<T extends ElementType> = {
  as?: T;
  variant?: CardVariant;
  padding?: keyof typeof paddings;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentPropsWithoutRef<T>, "as" | "className" | "children">;

export function Card<T extends ElementType = "div">({
  as,
  variant = "default",
  padding = "lg",
  className,
  children,
  ...rest
}: CardProps<T>) {
  const Tag: ElementType = as ?? "div";
  return (
    <Tag
      data-surface={variant === "dark" ? "dark" : "card"}
      className={cx("rounded-card", variants[variant], paddings[padding], className)}
      {...rest}
    >
      {children}
    </Tag>
  );
}

export function CardTitle({
  as: Tag = "h2",
  className,
  children,
}: {
  as?: "h1" | "h2" | "h3" | "h4";
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag className={cx("font-display text-title font-semibold tracking-display", className)}>{children}</Tag>
  );
}

export function CardDescription({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cx("mt-1 text-sm text-mute", className)}>{children}</p>;
}
