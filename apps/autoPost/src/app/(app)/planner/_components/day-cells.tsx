"use client";

import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Click-to-add region for an active posting day. Fills the remaining space in
 * the column so the whole empty area is clickable; the "+ Add" hint stays
 * subtle (and only fully reveals on hover when the day already has items).
 */
export function EmptyDayCell({
  onAdd,
  onDark,
  hasItems,
}: {
  onAdd: () => void;
  onDark?: boolean;
  hasItems?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onAdd}
      aria-label="Add post"
      className={cn(
        "group w-full flex-1 rounded-lg grid place-items-center transition",
        hasItems ? "min-h-[40px]" : "min-h-[100px]",
        onDark ? "hover:bg-cream/5" : "hover:bg-sage/[0.06]"
      )}
    >
      <span
        className={cn(
          "inline-flex items-center gap-1 text-xs transition",
          hasItems ? "opacity-0 group-hover:opacity-100" : "opacity-70 group-hover:opacity-100",
          onDark ? "text-cream/70" : "text-sage-deep/80"
        )}
      >
        <Plus className="h-3.5 w-3.5" /> Add
      </span>
    </button>
  );
}

/** Muted "rest day" cell for weekdays the user does not post on. */
export function NonPostingDayCell({ onDark }: { onDark?: boolean }) {
  return (
    <div
      className={cn(
        "w-full flex-1 min-h-[100px] rounded-lg grid place-items-center text-xs",
        onDark ? "text-cream/40" : "bg-cream-soft/60 text-ink/30"
      )}
    >
      <span className="flex flex-col items-center gap-1">
        <span className="text-lg leading-none">–</span>
        <span className="text-[10px] uppercase tracking-wider">Rest day</span>
      </span>
    </div>
  );
}
