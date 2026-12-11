import { cx, isSafeColor } from "@crackastore/ui";
import { useId } from "react";
import type { ProductArt } from "@/lib/data/types";

/**
 * Placeholder product artwork (vertical woven stripes) until merchants upload
 * real photos. Colours are merchant data, so they are validated as hex.
 */
const safe = (c: string, fallback: string) => (isSafeColor(c) ? c : fallback);

export function StripeArt({
  art,
  stripes = 5,
  label,
  className,
}: {
  art: ProductArt;
  stripes?: number;
  /** Alt text; omit for decorative use next to the product name. */
  label?: string;
  className?: string;
}) {
  const base = safe(art.base, "#2D6A6A");
  const stripe = safe(art.stripe, "#DAD7C8");
  const step = 100 / stripes;
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cx("block overflow-hidden", className)}
    >
      <rect width="100" height="100" fill={base} />
      {Array.from({ length: stripes }, (_, i) => (
        <rect key={i} x={i * step + step * 0.62} width={step * 0.2} height="100" fill={stripe} />
      ))}
    </svg>
  );
}

/** Arched woven motif used in the hero section. */
export function ArchArt({ color, gap, className }: { color: string; gap: string; className?: string }) {
  const fill = safe(color, "#E2A93B");
  const bg = safe(gap, "#9C3D2A");
  const bars = 10;
  const clip = useId();
  return (
    <svg viewBox="0 0 200 250" aria-hidden className={cx("block", className)}>
      <defs>
        <clipPath id={clip}>
          <path d="M0 250 V100 A100 100 0 0 1 200 100 V250 Z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width="200" height="250" fill={fill} />
        {Array.from({ length: bars }, (_, i) => (
          <rect key={i} x={i * 20 + 13} width="5" height="250" fill={bg} />
        ))}
        {[92, 180, 238].map((y) => (
          <rect key={y} y={y} width="200" height="4" fill={bg} />
        ))}
      </g>
    </svg>
  );
}
