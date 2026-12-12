import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cx } from "../lib/cx";

export type ButtonVariant = "primary" | "gold" | "secondary" | "danger" | "whatsapp" | "store" | "storeInverse";
export type ButtonSize = "sm" | "md" | "lg";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-brand text-brand-fg hover:brightness-110",
  gold: "bg-gold text-ink hover:brightness-95 dark:text-brand-fg",
  secondary: "border border-line bg-card text-ink hover:bg-brand-soft",
  /** Destructive confirmations (cancel orders, delete). */
  danger: "bg-red text-card hover:brightness-95 dark:text-brand-fg",
  whatsapp: "bg-whatsapp text-card hover:brightness-95",
  /** Storefront only: uses the merchant's theme colour. */
  store: "bg-store-primary text-store-on-primary hover:brightness-95",
  /** Storefront only: light button on the merchant colour (hero). */
  storeInverse: "bg-store-on-primary text-store-primary hover:brightness-95",
};

/** Outlined button on inverse surfaces (e.g. editor top bar, landing). */
const secondaryOnDark = "border border-on-inverse/25 bg-transparent text-on-inverse hover:bg-on-inverse/10";

const sizes: Record<ButtonSize, string> = {
  sm: "h-8 gap-1.5 px-3.5 text-sm",
  md: "min-h-11 gap-2 px-5 text-base",
  lg: "min-h-12 gap-2 px-6 text-lg",
};

interface ButtonOwnProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Leading icon (e.g. a Lucide icon element). */
  icon?: ReactNode;
  /** Trailing icon. */
  iconEnd?: ReactNode;
  fullWidth?: boolean;
  /** Use with variant="secondary" on ink surfaces. */
  onDark?: boolean;
}

export function buttonClassName({
  variant = "primary",
  size = "md",
  fullWidth,
  onDark,
  className,
}: ButtonOwnProps & { className?: string }) {
  return cx(
    "inline-flex shrink-0 items-center justify-center rounded-input font-bold whitespace-nowrap transition duration-200",
    "disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50",
    "[&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:stroke-[1.75]",
    variant === "secondary" && onDark ? secondaryOnDark : variants[variant],
    sizes[size],
    fullWidth && "w-full",
    className,
  );
}

export type ButtonProps = ButtonOwnProps & ComponentPropsWithoutRef<"button">;

export function Button({
  variant,
  size,
  icon,
  iconEnd,
  fullWidth,
  onDark,
  className,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClassName({ variant, size, fullWidth, onDark, className })}
      {...rest}
    >
      {icon}
      {children}
      {iconEnd}
    </button>
  );
}

export type ButtonLinkProps = ButtonOwnProps & ComponentPropsWithoutRef<typeof Link>;

export function ButtonLink({
  variant,
  size,
  icon,
  iconEnd,
  fullWidth,
  onDark,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link className={buttonClassName({ variant, size, fullWidth, onDark, className })} {...rest}>
      {icon}
      {children}
      {iconEnd}
    </Link>
  );
}
