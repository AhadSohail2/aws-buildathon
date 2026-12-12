import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "../lib/cx";

export interface ChipProps {
  children: ReactNode;
  icon?: ReactNode;
  /** When set, shows a remove button. Pass an accessible text via removeLabel. */
  onRemove?: () => void;
  removeLabel?: string;
  selected?: boolean;
  className?: string;
}

/** Neutral tag, e.g. product tags and collections. */
export function Chip({ children, icon, onRemove, removeLabel, selected, className }: ChipProps) {
  return (
    <span
      className={cx(
        "inline-flex h-7 items-center gap-1.5 rounded-pill border ps-3 text-sm font-medium",
        "[&_svg]:size-3.5 [&_svg]:stroke-[1.75]",
        onRemove ? "pe-1" : "pe-3",
        selected ? "border-brand bg-brand text-brand-fg" : "border-transparent bg-sand text-ink",
        className,
      )}
    >
      {icon}
      {children}
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel ?? `Remove ${typeof children === "string" ? children : "item"}`}
          className="inline-flex size-5 items-center justify-center rounded-full hover:bg-line"
        >
          <X aria-hidden />
        </button>
      ) : null}
    </span>
  );
}
