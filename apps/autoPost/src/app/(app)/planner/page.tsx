"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  PlatformFilter,
  type PlatformFilterValue,
} from "./_components/platform-filter";
import { WeekCalendar } from "./_components/week-calendar";
import { EditItemDialog, type DialogMode } from "./_components/edit-item-dialog";
import { GeneratePlanModal } from "./_components/generate-plan-modal";
import {
  STATUS_STYLE,
  contentTypeLabel,
  type AccountDTO,
  type PlanItemDTO,
} from "./_components/types";
import { dateKey, todayKey, weekDays } from "./_components/date-utils";

interface DialogState {
  mode: DialogMode;
  item: PlanItemDTO | null;
  date: string | null;
}

export default function Planner() {
  const [anchor, setAnchor] = useState(() => new Date());
  const [view, setView] = useState<"week" | "list">("week");
  const [platformFilter, setPlatformFilter] =
    useState<PlatformFilterValue>("instagram");

  const [accounts, setAccounts] = useState<AccountDTO[]>([]);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [items, setItems] = useState<PlanItemDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const [generateOpen, setGenerateOpen] = useState(false);
  const [dialog, setDialog] = useState<DialogState | null>(null);

  const week = useMemo(() => weekDays(anchor), [anchor]);
  const today = todayKey();

  const account = useMemo(
    () => accounts.find((a) => a.id === accountId) ?? null,
    [accounts, accountId]
  );

  const activeDays = useMemo(() => {
    const set = new Set<number>();
    account?.schedules.forEach((s) => {
      if (s.isActive) set.add(s.dayOfWeek);
    });
    return set;
  }, [account]);

  const itemsByDate = useMemo(() => {
    const map: Record<string, PlanItemDTO[]> = {};
    for (const item of items) {
      if (!item.scheduledDate) continue;
      (map[item.scheduledDate] ??= []).push(item);
    }
    return map;
  }, [items]);

  // No synchronous setState here: loading is toggled by the callers/initial
  // state, and every state write below happens after an await. This keeps the
  // mount effect free of the set-state-in-effect anti-pattern.
  const fetchData = useCallback(
    async (anchorDate: Date, accId: string | null) => {
      const days = weekDays(anchorDate);
      const params = new URLSearchParams({
        start: dateKey(days[0]),
        end: dateKey(days[6]),
      });
      if (accId) params.set("accountId", accId);

      try {
        const res = await fetch(`/api/content-plans?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Failed to load plan.");
        setAccounts(data.accounts ?? []);
        setAccountId(data.accountId ?? null);
        setItems(data.items ?? []);
      } catch (e) {
        toast.error((e as Error).message);
        setItems([]);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void (async () => {
      await fetchData(anchor, accountId);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor, fetchData]);

  const refetch = useCallback(() => {
    setLoading(true);
    void fetchData(anchor, accountId);
  }, [fetchData, anchor, accountId]);

  const shiftWeek = (n: number) => {
    setLoading(true);
    const next = new Date(anchor);
    next.setDate(next.getDate() + n * 7);
    setAnchor(next);
  };

  const openEdit = (item: PlanItemDTO) =>
    setDialog({ mode: "edit", item, date: item.scheduledDate });
  const openCreate = (date: string) =>
    setDialog({ mode: "create", item: null, date });

  const handleAddTop = () => {
    // Default to today when it's a posting day, else the first posting day in view.
    const todayInWeek = week.find(
      (d) => dateKey(d) === today && activeDays.has(d.getDay())
    );
    const firstPosting = week.find((d) => activeDays.has(d.getDay()));
    const target = todayInWeek ?? firstPosting ?? week[0];
    openCreate(dateKey(target));
  };

  const weekItemsCount = week.reduce(
    (sum, d) => sum + (itemsByDate[dateKey(d)]?.length ?? 0),
    0
  );

  const weekLabel = `${week[0].toLocaleDateString("en", {
    month: "short",
    day: "numeric",
  })} – ${week[6].toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })}`;

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <div className="text-sage text-xs uppercase tracking-[0.25em]">
            Content planner
          </div>
          <h1 className="mt-1 font-display text-5xl">
            This week.
            <span className="italic text-ink/50"> Planned with care.</span>
          </h1>
          <p className="mt-1 text-ink/60 text-sm">
            {weekItemsCount} {weekItemsCount === 1 ? "post" : "posts"} planned ·
            click any to edit.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="rounded-full"
            onClick={() => setGenerateOpen(true)}
            disabled={!accountId}
          >
            <Sparkles className="h-4 w-4" /> Generate plan
          </Button>
          <Button
            className="rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90"
            onClick={handleAddTop}
            disabled={!accountId}
          >
            <Plus className="h-4 w-4" /> Add item
          </Button>
        </div>
      </div>

      <PlatformFilter value={platformFilter} onChange={setPlatformFilter} />

      <div className="glass rounded-3xl p-3 flex flex-wrap items-center gap-3 justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => shiftWeek(-1)}
            className="h-9 w-9 grid place-items-center rounded-full hover:bg-cream-soft"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="font-display text-xl px-2">{weekLabel}</div>
          <button
            onClick={() => shiftWeek(1)}
            className="h-9 w-9 grid place-items-center rounded-full hover:bg-cream-soft"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <Button
            variant="ghost"
            size="sm"
            className="rounded-full ml-2"
            onClick={() => {
              setLoading(true);
              setAnchor(new Date());
            }}
          >
            Today
          </Button>
        </div>
        <div className="flex bg-cream-soft rounded-full p-0.5">
          <button
            onClick={() => setView("week")}
            className={cn(
              "px-4 h-8 rounded-full text-xs",
              view === "week" && "bg-background shadow-sm"
            )}
          >
            Week
          </button>
          <button
            onClick={() => setView("list")}
            className={cn(
              "px-4 h-8 rounded-full text-xs",
              view === "list" && "bg-background shadow-sm"
            )}
          >
            List
          </button>
        </div>
      </div>

      {!loading && accounts.length === 0 ? (
        <EmptyAccounts />
      ) : view === "week" ? (
        <WeekCalendar
          week={week}
          activeDays={activeDays}
          itemsByDate={itemsByDate}
          today={today}
          loading={loading}
          onItemClick={openEdit}
          onAdd={openCreate}
        />
      ) : (
        <ListView items={items} loading={loading} onItemClick={openEdit} />
      )}

      <GeneratePlanModal
        open={generateOpen}
        accountId={accountId}
        onClose={() => setGenerateOpen(false)}
        onGenerated={(startDate) => {
          const start = new Date(`${startDate}T00:00:00`);
          setLoading(true);
          setAnchor(start);
          void fetchData(start, accountId);
        }}
      />

      {dialog && (
        <EditItemDialog
          key={dialog.item?.id ?? dialog.date ?? "new"}
          open
          mode={dialog.mode}
          item={dialog.item}
          createDate={dialog.date}
          accountId={accountId}
          onClose={() => setDialog(null)}
          onChanged={refetch}
        />
      )}
    </div>
  );
}

function ListView({
  items,
  loading,
  onItemClick,
}: {
  items: PlanItemDTO[];
  loading: boolean;
  onItemClick: (item: PlanItemDTO) => void;
}) {
  if (loading) {
    return (
      <div className="glass rounded-3xl p-10 grid place-items-center">
        <Loader2 className="h-6 w-6 animate-spin text-sage-deep" />
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className="glass rounded-3xl py-16 text-center text-ink/50 text-sm">
        No plan items in this week.
      </div>
    );
  }
  const sorted = [...items].sort((a, b) =>
    (a.scheduledDate ?? "").localeCompare(b.scheduledDate ?? "")
  );
  return (
    <div className="glass rounded-3xl divide-y divide-border/40">
      {sorted.map((p) => {
        const status = STATUS_STYLE[p.status];
        const d = p.scheduledDate
          ? new Date(`${p.scheduledDate}T00:00:00`)
          : null;
        return (
          <button
            key={p.id}
            onClick={() => onItemClick(p)}
            className="w-full text-left grid grid-cols-[64px_1fr_auto] gap-4 items-center p-4 hover:bg-cream-soft/40 transition"
          >
            <div className="text-center rounded-xl bg-cream-soft py-2">
              <div className="font-display text-2xl text-sage-deep leading-none">
                {d ? d.getDate() : "—"}
              </div>
              <div className="text-[10px] text-ink/50 uppercase mt-1">
                {d ? d.toLocaleDateString("en", { month: "short" }) : ""}
              </div>
            </div>
            <div className="min-w-0">
              <div className="font-medium truncate">{p.topic || "Untitled"}</div>
              <div className="text-sm text-ink/60 line-clamp-1">
                {p.description}
              </div>
              <div className="text-xs text-ink/40 mt-1">
                {contentTypeLabel(p.contentType)}
                {p.suggestedCTA ? ` · CTA: ${p.suggestedCTA}` : ""}
              </div>
            </div>
            <span
              className={cn(
                "h-7 px-3 rounded-full text-[11px] inline-flex items-center",
                status.tone
              )}
            >
              {status.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function EmptyAccounts() {
  return (
    <div className="rounded-3xl border border-dashed border-border/70 bg-cream-soft/40 py-20 px-6 grid place-items-center text-center">
      <div className="font-display text-2xl">No connected account</div>
      <p className="mt-1 text-sm text-ink/50 max-w-sm">
        Connect an Instagram account in onboarding to start planning content.
      </p>
    </div>
  );
}
