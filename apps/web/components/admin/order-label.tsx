import { Pill, cx } from "@crackastore/ui";
import type { LabelColor, OrderLabel } from "@/lib/data/types";

/** Order label chip; colours reuse the pill tones. */
export function LabelPill({ label, className }: { label: Pick<OrderLabel, "name" | "color">; className?: string }) {
  return (
    <Pill tone={label.color} className={cx("max-w-40", className)}>
      <span className="truncate">{label.name}</span>
    </Pill>
  );
}

export const LABEL_COLOR_NAMES: Record<LabelColor, string> = {
  neutral: "Grey",
  gold: "Gold",
  green: "Green",
  red: "Red",
  blue: "Blue",
  ink: "Black",
};

/** Swatch classes per colour (the pill's dot colour). */
export const LABEL_SWATCH: Record<LabelColor, string> = {
  neutral: "bg-mute",
  gold: "bg-gold",
  green: "bg-green",
  red: "bg-red",
  blue: "bg-blue",
  ink: "bg-ink",
};
