"use client";

import { FaInstagram } from "react-icons/fa";
import { cn } from "@/lib/utils";

export type PlatformFilterValue = "instagram";

/** Icon filter for the planner. Instagram is the only platform. */
export function PlatformFilter({
  value,
  onChange,
}: {
  value: PlatformFilterValue;
  onChange: (value: PlatformFilterValue) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => onChange("instagram")}
        className={cn(
          "inline-flex items-center gap-2 h-9 px-4 rounded-full text-sm border transition",
          value === "instagram"
            ? "border-pink-400 bg-pink-50 text-pink-700"
            : "border-border bg-background text-ink/70 hover:bg-cream-soft"
        )}
      >
        <FaInstagram className="h-4 w-4" />
        Instagram
      </button>
    </div>
  );
}
