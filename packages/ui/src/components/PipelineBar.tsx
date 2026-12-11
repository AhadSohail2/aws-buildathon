import { cx } from "../lib/cx";
import { formatMoney } from "../lib/money";
import { Money } from "./Money";

export type PipelineTone = "sand" | "blueSoft" | "blue" | "gold" | "green" | "red";

const fills: Record<PipelineTone, string> = {
  sand: "bg-sand",
  blueSoft: "bg-blue-soft",
  blue: "bg-blue",
  gold: "bg-gold",
  green: "bg-green",
  red: "bg-red",
};

export interface PipelineSegment {
  key: string;
  label: string;
  /** A count, or integer paisa when format="money". */
  value: number;
  tone: PipelineTone;
}

export interface PipelineBarProps {
  segments: PipelineSegment[];
  /** count: big Fraunces numbers (parcels). money: mono Rs amounts (COD flow). */
  format?: "count" | "money";
  /** Accessible name for the bar, e.g. "Parcels by stage". */
  label: string;
  className?: string;
}

/** Proportional segmented bar plus a legend with values. */
export function PipelineBar({ segments, format = "count", label, className }: PipelineBarProps) {
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const describe = (s: PipelineSegment) =>
    `${s.label} ${format === "money" ? formatMoney(s.value) : s.value}`;

  return (
    <div className={className}>
      <div
        role="img"
        aria-label={`${label}: ${segments.map(describe).join(", ")}`}
        className="flex h-10 w-full gap-1"
      >
        {total > 0 &&
          segments
            .filter((s) => s.value > 0)
            .map((s) => (
              <div
                key={s.key}
                className={cx("min-w-3 rounded-segment", fills[s.tone])}
                style={{ flexGrow: s.value, flexBasis: 0 }}
              />
            ))}
        {total === 0 && <div className="flex-1 rounded-segment bg-sand" />}
      </div>

      <dl className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-x-6 gap-y-3">
        {segments.map((s) => (
          <div key={s.key} className="flex flex-col gap-1">
            <dt className="flex items-center gap-1.5 text-xs text-mute">
              <span aria-hidden className={cx("size-2 rounded-full", fills[s.tone])} />
              {s.label}
            </dt>
            <dd>
              {format === "money" ? (
                <Money amount={s.value} className="text-md text-ink" />
              ) : (
                <span className="font-display text-heading font-semibold tracking-display tabular-nums">
                  {s.value.toLocaleString("en-US")}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
