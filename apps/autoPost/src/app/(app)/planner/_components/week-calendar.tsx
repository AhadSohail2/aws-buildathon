"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { PlanItemCard } from "./plan-item-card";
import { EmptyDayCell, NonPostingDayCell } from "./day-cells";
import { dateKey } from "./date-utils";
import type { PlanItemDTO } from "./types";

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function DayColumn({
  date,
  index,
  isToday,
  isPostingDay,
  items,
  loading,
  onItemClick,
  onAdd,
}: {
  date: Date;
  index: number;
  isToday: boolean;
  isPostingDay: boolean;
  items: PlanItemDTO[];
  loading: boolean;
  onItemClick: (item: PlanItemDTO) => void;
  onAdd: (dateKey: string) => void;
}) {
  const key = dateKey(date);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.03 }}
      className={cn(
        "rounded-2xl p-3 min-h-[220px] border flex flex-col",
        isToday
          ? "bg-sage-deep text-cream border-sage-deep"
          : "bg-cream-soft border-transparent"
      )}
    >
      <div className="flex items-center justify-between mb-3">
        <div>
          <div
            className={cn(
              "text-[10px] uppercase tracking-wider",
              isToday ? "text-cream/70" : "text-ink/50"
            )}
          >
            {DAY_LABELS[index]}
          </div>
          <div
            className={cn(
              "font-display text-2xl leading-none",
              isToday ? "text-cream" : "text-ink"
            )}
          >
            {date.getDate()}
          </div>
        </div>
        {isToday && (
          <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-glow text-sage-deep font-medium">
            Today
          </span>
        )}
      </div>

      <div className="flex flex-col gap-2 flex-1">
        {loading ? (
          <div
            className={cn(
              "min-h-[100px] flex-1 rounded-lg animate-pulse",
              isToday ? "bg-cream/10" : "bg-background/70"
            )}
          />
        ) : !isPostingDay ? (
          <NonPostingDayCell onDark={isToday} />
        ) : items.length > 0 ? (
          <>
            {items.map((item) => (
              <PlanItemCard
                key={item.id}
                item={item}
                onClick={() => onItemClick(item)}
                onDark={isToday}
              />
            ))}
            <EmptyDayCell onAdd={() => onAdd(key)} onDark={isToday} hasItems />
          </>
        ) : (
          <EmptyDayCell onAdd={() => onAdd(key)} onDark={isToday} />
        )}
      </div>
    </motion.div>
  );
}

/**
 * Seven-column week grid. Posting days (from the account schedule) show items
 * or a "+ Add" cell; non-posting weekdays show a muted rest-day cell.
 */
export function WeekCalendar({
  week,
  activeDays,
  itemsByDate,
  today,
  loading,
  onItemClick,
  onAdd,
}: {
  week: Date[];
  activeDays: Set<number>;
  itemsByDate: Record<string, PlanItemDTO[]>;
  today: string;
  loading: boolean;
  onItemClick: (item: PlanItemDTO) => void;
  onAdd: (dateKey: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
      {week.map((date, i) => {
        const key = dateKey(date);
        return (
          <DayColumn
            key={key}
            date={date}
            index={i}
            isToday={key === today}
            isPostingDay={activeDays.has(date.getDay())}
            items={itemsByDate[key] ?? []}
            loading={loading}
            onItemClick={onItemClick}
            onAdd={onAdd}
          />
        );
      })}
    </div>
  );
}
