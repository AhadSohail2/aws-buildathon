"use client";

import { useMemo, useState } from "react";
import { FaInstagram } from "react-icons/fa";
import { toast } from "sonner";
import { Loader2, Sparkles } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { addDays, dateKey } from "./date-utils";

/**
 * "Generate plan" modal. Collects a date range + optional context and posts to
 * the AI generation endpoint. Posting days inside the range are derived
 * server-side from the account's onboarding schedule.
 */
export function GeneratePlanModal({
  open,
  accountId,
  onClose,
  onGenerated,
}: {
  open: boolean;
  accountId: string | null;
  onClose: () => void;
  /** Called with the new plan's start date so the page can jump + refetch. */
  onGenerated: (startDate: string) => void;
}) {
  const defaults = useMemo(() => {
    const tomorrow = addDays(new Date(), 1);
    return {
      start: dateKey(tomorrow),
      end: dateKey(addDays(tomorrow, 13)),
    };
  }, []);

  const [startDate, setStartDate] = useState(defaults.start);
  const [endDate, setEndDate] = useState(defaults.end);
  const [title, setTitle] = useState("");
  const [businessContext, setBusinessContext] = useState("");
  const [loading, setLoading] = useState(false);

  const minStart = dateKey(new Date());
  const maxEnd = useMemo(
    () => dateKey(addDays(new Date(`${startDate}T00:00:00`), 30)),
    [startDate]
  );

  async function handleGenerate() {
    if (!accountId) {
      toast.error("Connect an Instagram account first.");
      return;
    }
    if (endDate < startDate) {
      toast.error("End date must be after the start date.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/content-plans/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId,
          startDate,
          endDate,
          title: title.trim() || undefined,
          businessContext: businessContext.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Generation failed.");
      toast.success(`Plan created with ${data.items?.length ?? 0} items.`);
      onGenerated(startDate);
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !loading && onClose()}>
      <DialogContent className="max-w-lg p-0 overflow-hidden bg-background gap-0">
        <div className="bg-sage-deep text-cream p-6 relative overflow-hidden">
          <div className="absolute -bottom-12 -right-12 h-40 w-40 rounded-full halo opacity-25" />
          <div className="relative">
            <div className="text-[10px] uppercase tracking-[0.25em] text-cream/70 flex items-center gap-2">
              <Sparkles className="h-3 w-3" /> AI content plan
            </div>
            <div className="mt-1 font-display text-2xl">
              Generate a content plan
            </div>
            <p className="mt-1 text-sm text-cream/70">
              We&apos;ll draft a brief for each of your scheduled posting days.
            </p>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="space-y-1.5">
            <Label className="text-[10px] uppercase tracking-wider text-ink/50">
              Platform
            </Label>
            <div className="inline-flex items-center gap-2 h-9 px-4 rounded-full border border-pink-400 bg-pink-50 text-pink-700 text-sm">
              <FaInstagram className="h-4 w-4" /> Instagram
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-[10px] uppercase tracking-wider text-ink/50">
                Start date
              </Label>
              <Input
                type="date"
                value={startDate}
                min={minStart}
                onChange={(e) => setStartDate(e.target.value)}
                disabled={loading}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] uppercase tracking-wider text-ink/50">
                End date
              </Label>
              <Input
                type="date"
                value={endDate}
                min={startDate}
                max={maxEnd}
                onChange={(e) => setEndDate(e.target.value)}
                disabled={loading}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-[10px] uppercase tracking-wider text-ink/50">
              Plan title (optional)
            </Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Auto-generated from the month"
              disabled={loading}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-[10px] uppercase tracking-wider text-ink/50">
              Business context (optional)
            </Label>
            <Textarea
              value={businessContext}
              onChange={(e) => setBusinessContext(e.target.value)}
              placeholder="Upcoming launches, events, seasonal themes…"
              rows={3}
              disabled={loading}
            />
          </div>
        </div>

        <div className="p-4 border-t flex justify-end gap-2">
          <Button
            variant="ghost"
            onClick={onClose}
            disabled={loading}
            className="rounded-full"
          >
            Cancel
          </Button>
          <Button
            onClick={handleGenerate}
            disabled={loading}
            className="bg-sage-deep text-cream hover:bg-sage-deep/90 rounded-full"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {loading ? "Generating…" : "Generate plan"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
