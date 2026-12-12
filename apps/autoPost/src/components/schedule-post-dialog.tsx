"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CalendarClock, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function minScheduleValue(): string {
  const d = new Date(Date.now() + 5 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function SchedulePostDialog({
  open,
  postId,
  onClose,
  onScheduled,
}: {
  open: boolean;
  postId: string | null;
  onClose: () => void;
  onScheduled: () => void;
}) {
  const [scheduledFor, setScheduledFor] = useState("");
  const [saving, setSaving] = useState(false);

  const handleClose = () => {
    if (saving) return;
    setScheduledFor("");
    onClose();
  };

  const handleSchedule = async () => {
    if (!postId) return;
    if (!scheduledFor) {
      toast.error("Pick a date and time.");
      return;
    }
    if (new Date(scheduledFor).getTime() <= Date.now()) {
      toast.error("Scheduled time must be in the future.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/posts/${postId}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scheduledFor: new Date(scheduledFor).toISOString(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Schedule failed.");

      toast.success("Scheduled — it'll publish automatically.");
      setScheduledFor("");
      onScheduled();
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent className="max-w-sm rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Schedule post</DialogTitle>
          <DialogDescription>
            Pick when to publish. It goes live automatically — no confirmation needed.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <Label>Date &amp; time</Label>
          <Input
            type="datetime-local"
            min={minScheduleValue()}
            value={scheduledFor}
            onChange={(e) => setScheduledFor(e.target.value)}
            disabled={saving}
          />
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            className="rounded-full"
            onClick={handleClose}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            className="rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90"
            onClick={handleSchedule}
            disabled={saving || !scheduledFor}
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CalendarClock className="h-4 w-4" />
            )}
            Schedule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
