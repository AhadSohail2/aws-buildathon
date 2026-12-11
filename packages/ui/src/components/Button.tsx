import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cx } from "../lib/cx";

export type ButtonVariant = "primary" | "gold" | "secondary" | "danger" | "whatsapp" | "store" | "storeInverse";
export type ButtonSize = "sm" | "md" | "lg";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-ink text-paper hover:bg-ink-2",
  gold: "bg-gold text-ink hover:brightness-95",
  secondary: "border border-line bg-card text-ink hover:bg-paper",
  /** Destructive confirmations (cancel orders, delete). */
  danger: "bg-red text-card hover:brightness-95",
  whatsapp: "bg-whatsapp text-card hover:brightness-95",
  /** Storefront only: uses the merchant's theme colour. */
  store: "bg-store-primary text-store-on-primary hover:brightness-95",
  /** Storefront only: light button on the merchant colour (hero). */
  storeInverse: "bg-store-on-primary text-store-primary hover:brightness-95",
};

/** Outlined button on dark surfaces (e.g. editor top bar). */
const secondaryOnDark = "border border-paper/25 bg-transparent text-paper hover:bg-ink-2";

const sizes: Record<ButtonSize, string> = {
  sm: "h-8 gap-1.5 px-3.5 text-sm",
  md: "h-11 gap-2 px-5 text-base",
  lg: "h-13 gap-2 px-6 text-lg",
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
    "inline-flex shrink-0 items-center justify-center rounded-pill font-semibold whitespace-nowrap transition",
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

export type ButtonLinkProps = ButtonOwnProps &
  Omit<ComponentPropsWithoutRef<typeof Link>, "className"> & { className?: string };

/** A link that looks like a Button. */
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
