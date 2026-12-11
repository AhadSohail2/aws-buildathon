import { cx } from "../lib/cx";

export type CourierId = "postex" | "tcs" | "leopards" | "trax";

export const COURIERS: Record<CourierId, { name: string; initial: string }> = {
  postex: { name: "PostEx", initial: "P" },
  tcs: { name: "TCS", initial: "T" },
  leopards: { name: "Leopards", initial: "L" },
  trax: { name: "Trax", initial: "T" },
};

export interface CourierBadgeProps {
  courier: CourierId;
  size?: "sm" | "md" | "lg";
  /** Gold tile with an ink initial, for ink surfaces. */
  onDark?: boolean;
  className?: string;
}

/** Square initial badge: ink tile with a gold initial (inverted on dark surfaces). */
export function CourierBadge({ courier, size = "sm", onDark, className }: CourierBadgeProps) {
  return (
    <span
      aria-hidden
      className={cx(
        "inline-flex shrink-0 items-center justify-center",
        onDark ? "bg-gold text-ink" : "bg-ink text-gold",
        size === "sm" && "size-5.5 rounded-badge font-sans text-2xs font-bold",
        size === "md" && "size-7 rounded-segment font-display text-md font-semibold",
        size === "lg" && "size-10 rounded-input font-display text-title font-semibold",
        className,
      )}
    >
      {COURIERS[courier].initial}
    </span>
  );
}

export interface CourierChipProps extends CourierBadgeProps {
  /** Hide the name (badge only; the name stays available to screen readers). */
  hideName?: boolean;
}

export function CourierChip({ courier, size = "sm", hideName, className }: CourierChipProps) {
  const { name } = COURIERS[courier];
  return (
    <span className={cx("inline-flex items-center gap-2 text-ink", className)}>
      <CourierBadge courier={courier} size={size} />
      <span
        className={cx(
          hideName && "sr-only",
          size === "lg" ? "font-display text-title font-semibold tracking-display" : "text-sm font-medium",
        )}
      >
        {name}
      </span>
    </span>
  );
}
