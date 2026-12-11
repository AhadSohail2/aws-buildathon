import type { ReactNode } from "react";
import { cx } from "../lib/cx";
import { storeThemeStyle, type StoreTheme } from "../lib/store-theme";

export interface PhoneFrameProps {
  /** Merchant palette, injected as --store-* variables for everything inside. */
  theme: StoreTheme;
  children: ReactNode;
  /** Sticky bottom bar: totals + primary action. */
  bottomBar?: ReactNode;
  /**
   * true: draw a phone (status bar, rounded frame) for previews and the editor.
   * false: the real mobile storefront shell, full width up to a phone column.
   */
  chrome?: boolean;
  className?: string;
}

/** Storefront mobile shell with a sticky bottom bar. */
export function PhoneFrame({ theme, children, bottomBar, chrome = true, className }: PhoneFrameProps) {
  return (
    <div
      style={storeThemeStyle(theme)}
      className={cx(
        "flex flex-col bg-store-bg text-ink",
        chrome
          ? "h-211 w-97.5 max-w-full overflow-hidden rounded-frame border border-line shadow-mockup"
          : "mx-auto min-h-dvh w-full max-w-120",
        className,
      )}
    >
      {chrome ? (
        <div aria-hidden className="flex h-11 shrink-0 items-center justify-between px-7 text-sm font-semibold">
          <span>9:41</span>
          <span className="flex items-center gap-1.5 text-2xs">
            5G
            <span className="flex items-end gap-0.5">
              <span className="h-1.5 w-0.75 rounded-full bg-ink" />
              <span className="h-2 w-0.75 rounded-full bg-ink" />
              <span className="h-2.5 w-0.75 rounded-full bg-ink" />
            </span>
          </span>
        </div>
      ) : null}

      <div className={cx("flex-1 px-5 pb-6", chrome && "overflow-y-auto")}>{children}</div>

      {bottomBar ? (
        <div
          className={cx(
            "sticky bottom-0 shrink-0 border-t border-line bg-card px-5 pt-4",
            chrome ? "pb-6" : "pb-[max(--spacing(4),env(safe-area-inset-bottom))]",
          )}
        >
          {bottomBar}
        </div>
      ) : null}
    </div>
  );
}
