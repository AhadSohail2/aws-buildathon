"use client";

import { FaInstagram } from "react-icons/fa";
import { FileText, Hash } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  contentTypeLabel,
  STATUS_STYLE,
  type PlanItemDTO,
} from "./types";

/**
 * A single content-brief card in the calendar grid. Click opens the edit dialog.
 * Visual status is conveyed by a colored left border accent.
 */
export function PlanItemCard({
  item,
  onClick,
  onDark,
}: {
  item: PlanItemDTO;
  onClick: () => void;
  onDark?: boolean;
}) {
  const status = STATUS_STYLE[item.status];
  const tags = item.hashtags.slice(0, 2);

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full text-left rounded-lg border border-l-4 p-3 min-h-[150px] flex flex-col transition cursor-pointer hover:shadow-md",
        status.border,
        item.status === "SKIPPED" && "opacity-60",
        onDark
          ? "bg-cream/95 border-y-cream/20 border-r-cream/20"
          : "bg-background border-y-border/60 border-r-border/60"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <span className="h-4 w-4 rounded-md grid place-items-center text-white bg-gradient-to-br from-pink-500 to-orange-500 shrink-0">
            <FaInstagram className="h-2.5 w-2.5" />
          </span>
          <span className="text-[9px] uppercase tracking-wider text-ink/45 truncate">
            {item.goal || contentTypeLabel(item.contentType)}
          </span>
        </span>
        <span
          className={cn(
            "text-[9px] px-1.5 py-0.5 rounded-full shrink-0",
            status.tone
          )}
        >
          {status.label}
        </span>
      </div>

      <div className="mt-2 text-sm font-medium leading-snug text-ink line-clamp-2">
        {item.topic || "Untitled"}
      </div>
      {item.description && (
        <div className="mt-1 text-[11px] text-ink/50 line-clamp-2">
          {item.description}
        </div>
      )}

      <div className="mt-auto pt-2 border-t border-border/50 flex items-center gap-2 text-[10px] text-ink/50">
        <span className="inline-flex items-center gap-1">
          <FileText className="h-3 w-3" />
          {contentTypeLabel(item.contentType)}
        </span>
        {tags.length > 0 && (
          <span className="inline-flex items-center gap-1 truncate">
            <Hash className="h-3 w-3 shrink-0" />
            <span className="truncate">
              {tags.map((t) => `#${t.replace(/^#/, "")}`).join(" ")}
            </span>
          </span>
        )}
      </div>
    </button>
  );
}
