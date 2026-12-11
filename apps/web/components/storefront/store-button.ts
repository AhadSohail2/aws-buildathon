import { cx } from "@crackastore/ui";

/**
 * Store button. Shape, height, padding, text size and letter case follow the
 * store's look (CSS variables from storeLookStyle); with the "outline" button
 * style, solid buttons render outlined (see [data-buttons] in globals.css).
 * "lg" is for the main call to action on cart, checkout and product pages.
 */
export function storeButtonClass(kind: "solid" | "outline", onDark: boolean, className?: string, size: "md" | "lg" = "md") {
  return cx(
    "store-btn inline-flex items-center justify-center gap-2 rounded-pill font-semibold whitespace-nowrap transition",
    "px-(--store-btn-px,1.5rem) text-(length:--store-btn-text,15px) [letter-spacing:var(--store-btn-tracking,normal)] [text-transform:var(--store-btn-case,none)]",
    size === "lg" ? "h-[calc(var(--store-btn-h,3rem)+0.25rem)]" : "h-(--store-btn-h,3rem)",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current",
    kind === "solid"
      ? onDark
        ? "store-btn-solid-dark bg-store-on-primary text-store-primary hover:opacity-90"
        : "store-btn-solid bg-store-primary text-store-on-primary hover:brightness-95"
      : onDark
        ? "border border-current/60 hover:bg-[#fff]/10"
        : "border border-ink/25 hover:border-ink hover:bg-ink/5",
    className,
  );
}
