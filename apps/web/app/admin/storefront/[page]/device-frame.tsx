import type { ReactNode } from "react";
import { cx } from "@crackastore/ui";

export type PreviewDevice = "desktop" | "tablet" | "mobile";

export const DEVICE_WIDTH: Record<PreviewDevice, number> = {
  desktop: 1280,
  tablet: 768,
  mobile: 390,
};

/** Read `?device=` from the URL; anything else is ignored. */
export function parsePreviewDevice(raw: unknown): PreviewDevice | null {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return v === "desktop" || v === "tablet" || v === "mobile" ? v : null;
}

/** Browser chrome for desktop and tablet previews. */
export function BrowserChrome({ host, width, scale }: { host: string; width: number; scale: number }) {
  return (
    <div className="flex items-center gap-2 bg-sand/70 px-4 py-2">
      <span className="size-2.5 rounded-full bg-red" />
      <span className="size-2.5 rounded-full bg-gold" />
      <span className="size-2.5 rounded-full bg-green" />
      <span className="ms-2 truncate rounded-pill bg-card px-3 py-0.5 font-mono text-xs text-mute">{host}</span>
      <span className="ms-auto font-mono text-2xs text-mute">
        {width}px{scale < 1 ? ` · ${Math.round(scale * 100)}%` : ""}
      </span>
    </div>
  );
}

/**
 * Phone bezel around the preview. Sits outside the zoomed store so the
 * store’s container queries still see the real 390px width.
 */
export function PhoneBezel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("overflow-hidden rounded-[1.85rem] border-[3px] border-ink bg-ink shadow-mockup", className)}>
      <div aria-hidden className="flex h-8 items-center justify-between px-5 text-[11px] font-semibold text-paper">
        <span>9:41</span>
        <span className="flex items-center gap-1.5">
          <span className="flex items-end gap-0.5">
            <span className="h-1.5 w-0.75 rounded-full bg-paper/70" />
            <span className="h-2 w-0.75 rounded-full bg-paper/70" />
            <span className="h-2.5 w-0.75 rounded-full bg-paper/90" />
            <span className="h-3 w-0.75 rounded-full bg-paper" />
          </span>
          <span className="h-2.5 w-4 rounded-[2px] border border-paper/80">
            <span className="m-px block h-full w-2.5 rounded-[1px] bg-paper" />
          </span>
        </span>
      </div>
      <div className="overflow-hidden bg-card">{children}</div>
      <div aria-hidden className="flex justify-center bg-ink py-2.5">
        <span className="h-1 w-28 rounded-full bg-paper/35" />
      </div>
    </div>
  );
}
