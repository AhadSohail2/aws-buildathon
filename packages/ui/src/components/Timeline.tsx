import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "../lib/cx";

export type TimelineStepStatus = "done" | "current" | "upcoming";

export interface TimelineStep {
  id: string;
  title: ReactNode;
  meta?: ReactNode;
  /** Render meta in mono (tracking numbers). */
  metaMono?: boolean;
  status: TimelineStepStatus;
}

export interface TimelineProps {
  steps: TimelineStep[];
  label: string;
  className?: string;
}

function Marker({ status }: { status: TimelineStepStatus }) {
  if (status === "done")
    return (
      <span className="relative z-10 flex size-6 items-center justify-center rounded-full bg-green text-card">
        <Check aria-hidden className="size-3.5 stroke-3" />
      </span>
    );
  if (status === "current")
    return (
      <span className="relative z-10 flex size-6 items-center justify-center rounded-full bg-gold">
        <span className="size-2 rounded-full bg-ink" />
      </span>
    );
  return <span className="relative z-10 block size-6 rounded-full border-[1.5px] border-mute/50 bg-card" />;
}

const statusText: Record<TimelineStepStatus, string> = {
  done: "Done",
  current: "Current step",
  upcoming: "Upcoming",
};

/**
 * Steps with a rail. Works in either order (newest-first on order detail,
 * oldest-first on tracking): the rail between two steps is green when
 * neither of them is upcoming.
 */
export function Timeline({ steps, label, className }: TimelineProps) {
  return (
    <ol aria-label={label} className={cx("flex flex-col", className)}>
      {steps.map((step, i) => {
        const next = steps[i + 1];
        const railActive = next && step.status !== "upcoming" && next.status !== "upcoming";
        return (
          <li
            key={step.id}
            aria-current={step.status === "current" ? "step" : undefined}
            className="relative flex gap-3 pb-5 last:pb-0"
          >
            {next ? (
              <span
                aria-hidden
                className={cx("absolute start-2.75 top-6 bottom-0 w-0.5", railActive ? "bg-green" : "bg-line")}
              />
            ) : null}
            <Marker status={step.status} />
            <div className="min-w-0 pt-0.5">
              <span className="sr-only">{statusText[step.status]}: </span>
              <p className={cx("text-md font-medium", step.status === "upcoming" ? "text-mute" : "text-ink")}>
                {step.title}
              </p>
              {step.meta ? (
                <p className={cx("mt-0.5 text-xs text-mute", step.metaMono && "font-mono")}>{step.meta}</p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
