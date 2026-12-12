"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowUpRight,
  Loader2,
  Save,
  SkipForward,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  CONTENT_TYPE_OPTIONS,
  STATUS_STYLE,
  type ContentType,
  type PlanItemDTO,
} from "./types";

export type DialogMode = "edit" | "create";

interface DraftState {
  topic: string;
  description: string;
  contentType: ContentType;
  caption: string;
  hashtags: string[];
  suggestedCTA: string;
}

const EMPTY_DRAFT: DraftState = {
  topic: "",
  description: "",
  contentType: "image_post",
  caption: "",
  hashtags: [],
  suggestedCTA: "",
};

function draftFromItem(item: PlanItemDTO): DraftState {
  return {
    topic: item.topic ?? "",
    description: item.description ?? "",
    contentType: (item.contentType as ContentType) ?? "image_post",
    caption: item.caption ?? "",
    hashtags: item.hashtags ?? [],
    suggestedCTA: item.suggestedCTA ?? "",
  };
}

function parseHashtags(input: string): string[] {
  return input
    .split(/[,\s]+/)
    .map((t) => t.replace(/^#+/, "").trim())
    .filter(Boolean);
}

/**
 * Unified create/view/edit dialog for a plan item. POSTED items are read-only.
 */
export function EditItemDialog({
  open,
  mode,
  item,
  createDate,
  accountId,
  onClose,
  onChanged,
}: {
  open: boolean;
  mode: DialogMode;
  item: PlanItemDTO | null;
  createDate: string | null;
  accountId: string | null;
  onClose: () => void;
  /** Called after any mutation so the page can refetch. */
  onChanged: () => void;
}) {
  const router = useRouter();
  // The page remounts this dialog (via `key`) whenever the target item/date
  // changes, so initial state can be derived from props — no reset effect.
  const [draft, setDraft] = useState<DraftState>(() =>
    mode === "edit" && item ? draftFromItem(item) : EMPTY_DRAFT
  );
  const [hashtagInput, setHashtagInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const status = item?.status ?? "PENDING";
  const readOnly = mode === "edit" && status === "POSTED";
  const scheduledDate = mode === "edit" ? item?.scheduledDate : createDate;
  const busy = saving || generating || skipping || deleting;

  const set = <K extends keyof DraftState>(key: K, value: DraftState[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const commitHashtagInput = () => {
    const parsed = parseHashtags(hashtagInput);
    if (parsed.length === 0) return;
    setDraft((d) => ({
      ...d,
      hashtags: Array.from(new Set([...d.hashtags, ...parsed])),
    }));
    setHashtagInput("");
  };

  const removeHashtag = (tag: string) =>
    setDraft((d) => ({ ...d, hashtags: d.hashtags.filter((t) => t !== tag) }));

  const payload = () => ({
    topic: draft.topic.trim(),
    description: draft.description.trim() || null,
    contentType: draft.contentType,
    caption: draft.caption.trim() || null,
    hashtags: Array.from(
      new Set([...draft.hashtags, ...parseHashtags(hashtagInput)])
    ),
    suggestedCTA: draft.suggestedCTA.trim() || null,
  });

  async function handleSave() {
    if (!draft.topic.trim()) {
      toast.error("Topic is required.");
      return;
    }
    setSaving(true);
    try {
      let res: Response;
      if (mode === "create") {
        if (!accountId || !createDate) throw new Error("Missing account or date.");
        res = await fetch("/api/content-plans/items", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accountId,
            scheduledDate: createDate,
            ...payload(),
          }),
        });
      } else {
        if (!item) throw new Error("No item.");
        res = await fetch(`/api/content-plans/items/${item.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload()),
        });
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Save failed.");
      toast.success(mode === "create" ? "Item added." : "Changes saved.");
      onChanged();
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerate() {
    if (!item) return;
    setGenerating(true);
    try {
      const res = await fetch(
        `/api/content-plans/items/${item.id}/generate-post`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Generation failed.");
      toast.success("Draft created!", {
        action: {
          label: "View in Posts",
          onClick: () => router.push(`/studio?post=${data.postId}`),
        },
      });
      onChanged();
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGenerating(false);
    }
  }

  async function handleSkip() {
    if (!item) return;
    setSkipping(true);
    try {
      const res = await fetch(`/api/content-plans/items/${item.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "SKIPPED" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Update failed.");
      toast.success("Marked as skipped.");
      onChanged();
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSkipping(false);
    }
  }

  async function handleDelete() {
    if (!item) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/content-plans/items/${item.id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Delete failed.");
      toast.success("Item deleted.");
      onChanged();
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDeleting(false);
    }
  }

  const dateLabel = scheduledDate
    ? new Date(`${scheduledDate}T00:00:00`).toLocaleDateString("en", {
        weekday: "long",
        month: "long",
        day: "numeric",
      })
    : "—";

  const statusStyle = STATUS_STYLE[status];

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl p-0 overflow-hidden bg-background gap-0">
        <div className="bg-sage-deep text-cream p-6 relative overflow-hidden">
          <div className="absolute -bottom-12 -right-12 h-40 w-40 rounded-full halo opacity-25" />
          <div className="relative flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-[0.25em] text-cream/70">
                {dateLabel}
              </div>
              <div className="mt-1 font-display text-2xl">
                {mode === "create" ? "New plan item" : "Edit plan item"}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {mode === "edit" && (
                <span
                  className={cn(
                    "text-[10px] px-2 py-1 rounded-full",
                    statusStyle.tone
                  )}
                >
                  {statusStyle.label}
                </span>
              )}
              <button
                onClick={onClose}
                className="h-8 w-8 grid place-items-center rounded-full hover:bg-cream/10 text-cream"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto">
          <Field label="Title">
            <Input
              value={draft.topic}
              onChange={(e) => set("topic", e.target.value)}
              placeholder="What's this post about?"
              disabled={readOnly}
            />
          </Field>

          <Field label="Description / brief">
            <Textarea
              value={draft.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="The angle or creative direction…"
              rows={2}
              disabled={readOnly}
            />
          </Field>

          <Field label="Content type">
            <Select
              value={draft.contentType}
              onValueChange={(v) => set("contentType", v as ContentType)}
              disabled={readOnly}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CONTENT_TYPE_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label="Caption">
            <Textarea
              value={draft.caption}
              onChange={(e) => set("caption", e.target.value)}
              placeholder="The post caption (the AI will refine this when generating)…"
              rows={4}
              disabled={readOnly}
            />
          </Field>

          <Field label="Hashtags">
            <div className="flex flex-wrap gap-1.5 mb-2">
              {draft.hashtags.map((tag) => (
                <span
                  key={tag}
                  className="group inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-cream-soft border border-border text-ink/70"
                >
                  #{tag}
                  {!readOnly && (
                    <button
                      onClick={() => removeHashtag(tag)}
                      className="text-ink/40 hover:text-destructive transition"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            {!readOnly && (
              <Input
                value={hashtagInput}
                onChange={(e) => setHashtagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    commitHashtagInput();
                  }
                }}
                onBlur={commitHashtagInput}
                placeholder="Type a tag and press Enter or comma…"
              />
            )}
          </Field>

          <Field label="Suggested CTA">
            <Input
              value={draft.suggestedCTA}
              onChange={(e) => set("suggestedCTA", e.target.value)}
              placeholder="e.g. Save this for later"
              disabled={readOnly}
            />
          </Field>

          {readOnly && item?.generatedPost && (
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => router.push(`/studio?post=${item.generatedPost!.id}`)}
            >
              View Post <ArrowUpRight className="h-4 w-4" />
            </Button>
          )}
        </div>

        {!readOnly && (
          <div className="p-4 border-t flex flex-wrap items-center gap-2">
            <Button
              onClick={handleSave}
              disabled={busy}
              className="bg-sage-deep text-cream hover:bg-sage-deep/90 rounded-full"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save changes
            </Button>

            {mode === "edit" && status !== "SKIPPED" && (
              <Button
                variant="outline"
                onClick={handleGenerate}
                disabled={busy}
                className="rounded-full"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Generate post
              </Button>
            )}

            {mode === "edit" && status !== "SKIPPED" && (
              <Button
                variant="ghost"
                onClick={handleSkip}
                disabled={busy}
                className="rounded-full text-ink/60"
              >
                {skipping ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <SkipForward className="h-4 w-4" />
                )}
                Mark skipped
              </Button>
            )}

            {mode === "edit" && (
              <Button
                variant="ghost"
                onClick={handleDelete}
                disabled={busy}
                className="rounded-full text-destructive hover:text-destructive hover:bg-destructive/10 ml-auto"
              >
                {deleting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                Delete
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[10px] uppercase tracking-wider text-ink/50">
        {label}
      </Label>
      {children}
    </div>
  );
}
