import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cx } from "../lib/cx";

type Tone = "card" | "paper" | "ghost" | "onDark";

const tones: Record<Tone, string> = {
  card: "border border-line bg-card text-ink hover:bg-paper",
  paper: "bg-paper text-ink hover:bg-sand",
  ghost: "text-mute hover:bg-sand hover:text-ink",
  onDark: "text-on-inverse-mute hover:bg-on-inverse/10 hover:text-on-inverse",
};

function classes(tone: Tone, size: "sm" | "md", className?: string) {
  return cx(
    "inline-flex shrink-0 items-center justify-center rounded-full transition",
    "disabled:cursor-not-allowed disabled:opacity-50",
    "[&_svg]:stroke-[1.75]",
    size === "sm" ? "size-8 [&_svg]:size-4" : "size-10 [&_svg]:size-4.5",
    tones[tone],
    className,
  );
}

interface Common {
  /** Required: icon-only buttons need an accessible name. */
  label: string;
  icon: ReactNode;
  tone?: Tone;
  size?: "sm" | "md";
  className?: string;
}

/** Round icon-only button: back, bag, undo, copy. */
export function IconButton({
  label,
  icon,
  tone = "card",
  size = "md",
  className,
  type = "button",
  ...rest
}: Common & Omit<ComponentPropsWithoutRef<"button">, "children">) {
  return (
    <button type={type} aria-label={label} title={label} className={classes(tone, size, className)} {...rest}>
      {icon}
    </button>
  );
}

export function IconLink({
  label,
  icon,
  tone = "card",
  size = "md",
  className,
  ...rest
}: Common & Omit<ComponentPropsWithoutRef<typeof Link>, "children" | "className">) {
  return (
    <Link aria-label={label} title={label} className={classes(tone, size, className)} {...rest}>
      {icon}
    </Link>
  );
}
