import { cx, isSafeColor } from "@crackastore/ui";
import { useId, type ReactNode } from "react";
import type { ProductArt } from "@/lib/data/types";

/**
 * Flat garment placeholders until merchants upload photos.
 * Same light weight as the demo clothing cards: solid fills, thin trim, no stripes.
 */
const safe = (c: string, fallback: string) => (isSafeColor(c) ? c : fallback);

export type GarmentKind = "kameez" | "shalwar" | "kurta" | "shawl";

/** Stable silhouette from a colour so variants stay consistent. */
export function garmentKind(seed: string): GarmentKind {
  const n = [...seed.toLowerCase()].reduce((a, c) => a + c.charCodeAt(0), 0);
  return (["kameez", "shalwar", "kurta", "shawl"] as const)[n % 4]!;
}

function shadeOf(hex: string, amount = 0.22): string {
  const h = hex.length === 4 ? hex.replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3") : hex;
  if (!isSafeColor(h)) return "#6B6B6B";
  const [r, g, b] = [1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - amount)));
  return `#${[r, g, b].map((n) => n!.toString(16).padStart(2, "0")).join("")}`;
}

function Kameez({ cloth, shade, trim }: { cloth: string; shade: string; trim: string }) {
  return (
    <g>
      <path
        d="M110 70 L150 56 Q200 82 250 56 L290 70 L352 128 L322 170 L292 148 L292 330 L108 330 L108 148 L78 170 L48 128 Z"
        fill={cloth}
      />
      <path d="M150 56 Q200 82 250 56 L246 62 Q200 98 154 62 Z" fill={shade} />
      <path d="M200 90 L200 190" stroke={shade} strokeWidth="3" />
      <path d="M108 148 L108 330 L292 330 L292 148" fill="none" stroke={shade} strokeWidth="2" />
      <path d="M112 318 H288" stroke={trim} strokeWidth="6" strokeDasharray="2 10" strokeLinecap="round" />
    </g>
  );
}

function Shalwar({ cloth, shade, trim }: { cloth: string; shade: string; trim: string }) {
  return (
    <g>
      <path d="M100 56 H300 L312 120 L262 340 H212 L200 160 L188 340 H138 L88 120 Z" fill={cloth} />
      <path d="M100 56 H300 L304 86 H96 Z" fill={shade} />
      <path d="M200 160 L212 340 M200 160 L188 340" stroke={shade} strokeWidth="2" fill="none" />
      <path d="M140 326 H186 M214 326 H260" stroke={trim} strokeWidth="5" strokeLinecap="round" />
    </g>
  );
}

function Kurta({ cloth, shade, trim }: { cloth: string; shade: string; trim: string }) {
  return (
    <g>
      <path
        d="M112 64 L152 50 Q200 78 248 50 L288 64 L356 134 L326 178 L294 154 L294 336 L106 336 L106 154 L74 178 L44 134 Z"
        fill={cloth}
      />
      <path d="M152 50 Q200 78 248 50 L244 58 Q200 92 156 58 Z" fill={shade} />
      <path d="M200 84 V196" stroke={shade} strokeWidth="3" />
      <g fill={trim}>
        <circle cx="200" cy="112" r="3.5" />
        <circle cx="200" cy="136" r="3.5" />
        <circle cx="200" cy="160" r="3.5" />
      </g>
      <path
        d="M176 100 Q200 120 224 100"
        stroke={trim}
        strokeWidth="2.5"
        fill="none"
        strokeDasharray="3 5"
        strokeLinecap="round"
      />
      <path d="M110 320 H290" stroke={trim} strokeWidth="5" strokeDasharray="2 9" strokeLinecap="round" />
    </g>
  );
}

function Shawl({ cloth, shade, trim }: { cloth: string; shade: string; trim: string }) {
  return (
    <g>
      <path d="M70 90 H330 L310 310 H90 Z" fill={cloth} />
      <path d="M70 90 H330 L322 130 H78 Z" fill={shade} />
      <path
        d="M110 150 Q200 190 290 150"
        fill="none"
        stroke={trim}
        strokeWidth="3"
        strokeDasharray="4 8"
        strokeLinecap="round"
      />
      <path
        d="M120 220 Q200 250 280 220"
        fill="none"
        stroke={shade}
        strokeWidth="2"
        strokeDasharray="3 7"
        strokeLinecap="round"
      />
      {[100, 140, 180, 220, 260, 300].map((x) => (
        <path key={x} d={`M${x} 310 V340`} stroke={trim} strokeWidth="4" strokeLinecap="round" />
      ))}
    </g>
  );
}

const garments: Record<GarmentKind, (p: { cloth: string; shade: string; trim: string }) => ReactNode> = {
  kameez: (p) => <Kameez {...p} />,
  shalwar: (p) => <Shalwar {...p} />,
  kurta: (p) => <Kurta {...p} />,
  shawl: (p) => <Shawl {...p} />,
};

export function StripeArt({
  art,
  stripes: _stripes = 5,
  label,
  className,
  kind,
}: {
  art: ProductArt;
  /** Kept for call-site compatibility; garments ignore stripe count. */
  stripes?: number;
  /** Alt text; omit for decorative use next to the product name. */
  label?: string;
  className?: string;
  kind?: GarmentKind;
}) {
  const cloth = safe(art.base, "#2D6A6A");
  const trim = safe(art.stripe, "#DAD7C8");
  const shade = shadeOf(cloth);
  const silhouette = kind ?? garmentKind(cloth);
  return (
    <svg
      viewBox="0 0 400 400"
      preserveAspectRatio="xMidYMid slice"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cx("block overflow-hidden", className)}
    >
      <rect width="400" height="400" fill="#EDE8DC" />
      <path d="M0 399 H400" stroke={shade} strokeOpacity=".25" />
      {garments[silhouette]({ cloth, shade, trim })}
    </svg>
  );
}

/** Soft draped kurta silhouette for empty hero / image-text slots (no window bars). */
export function ArchArt({ color, gap, className }: { color: string; gap: string; className?: string }) {
  const cloth = safe(color, "#E2A93B");
  const bg = safe(gap, "#9C3D2A");
  const shade = shadeOf(cloth, 0.18);
  const trim = shadeOf(bg, 0.1);
  const clip = useId();
  return (
    <svg viewBox="0 0 200 250" aria-hidden className={cx("block", className)}>
      <defs>
        <clipPath id={clip}>
          <rect width="200" height="250" rx="12" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width="200" height="250" fill={bg} />
        <g transform="translate(0 8) scale(0.5)">
          <Kurta cloth={cloth} shade={shade} trim={trim} />
        </g>
      </g>
    </svg>
  );
}
