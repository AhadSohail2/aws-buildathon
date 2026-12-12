"use client";

import { FaInstagram, FaLinkedin } from "react-icons/fa";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type PlatformFilterValue = "instagram";

/**
 * Icon-based platform filter. Instagram is the only enabled platform today;
 * LinkedIn is rendered disabled with a "Coming soon" tooltip.
 */
export function PlatformFilter({
  value,
  onChange,
}: {
  value: PlatformFilterValue;
  onChange: (value: PlatformFilterValue) => void;
}) {
  return (
    <TooltipProvider delayDuration={150}>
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

        <Tooltip>
          <TooltipTrigger asChild>
            <span
              aria-disabled
              className="inline-flex items-center gap-2 h-9 px-4 rounded-full text-sm border border-border bg-cream-soft/60 text-ink/35 cursor-not-allowed"
            >
              <FaLinkedin className="h-4 w-4" />
              LinkedIn
            </span>
          </TooltipTrigger>
          <TooltipContent>Coming soon</TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  );
}
