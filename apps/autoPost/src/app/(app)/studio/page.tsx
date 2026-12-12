"use client";

import { FaInstagram, FaLinkedin } from "react-icons/fa";
import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Save, Send, Sparkles, CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { ImgPlaceholder } from "@/components/img-placeholder";
import { SchedulePostDialog } from "@/components/schedule-post-dialog";
import { mediaUrl } from "@/lib/media-url";

type Platform = "instagram" | "linkedin";

interface ConnectedAccount {
  id: string;
  platform: string;
  username: string | null;
}

interface StudioResult {
  postId: string;
  imageUrl: string | null;
  /** "brand-template" / "product-template" when the image is a rendered template, not AI. */
  imageProvider?: string | null;
  caption: string;
  hashtags: string[];
  cta: string;
  generatedPrompt?: string;
  brandTier?: 1 | 2 | 3;
  warning?: string;
  brandProfileMissing?: boolean;
  message?: string;
}

const EMPTY_RESULT: StudioResult = {
  postId: "",
  imageUrl: null,
  caption: "",
  hashtags: [],
  cta: "",
};

export default function Studio() {
  const [platform, setPlatform] = useState<Platform>("instagram");
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);
  const [topic, setTopic] = useState("");
  const [imageDirection, setImageDirection] = useState("");
  const [result, setResult] = useState<StudioResult>(EMPTY_RESULT);
  const [editPrompt, setEditPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [latencyLabel, setLatencyLabel] = useState<string | null>(null);

  const hasAccount = accounts.some(
    (a) => a.platform.toLowerCase() === platform
  );
  const canPublish = platform === "instagram" && hasAccount;
  const hasResult = Boolean(result.postId);
  const isTemplateImage = /-template$/.test(result.imageProvider ?? "");

  useEffect(() => {
    fetch("/api/onboarding/accounts")
      .then((r) => r.json())
      .then((d) => setAccounts(d.accounts ?? []))
      .catch(() => toast.error("Could not load connected accounts."));
  }, []);

  const applyPost = useCallback((data: Partial<StudioResult> & { postId: string }) => {
    setResult({
      postId: data.postId,
      imageUrl: data.imageUrl ?? null,
      imageProvider: data.imageProvider ?? null,
      caption: data.caption ?? "",
      hashtags: data.hashtags ?? [],
      cta: data.cta ?? "",
      generatedPrompt: data.generatedPrompt,
      brandTier: data.brandTier,
      warning: data.warning,
      brandProfileMissing: data.brandProfileMissing,
      message: data.message,
    });
  }, []);

  useEffect(() => {
    const postId = new URLSearchParams(window.location.search).get("post");
    if (!postId) return;

    fetch(`/api/studio/post?postId=${encodeURIComponent(postId)}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "Failed to load post.");
        if (data.platform === "linkedin" || data.platform === "instagram") {
          setPlatform(data.platform);
        }
        applyPost({
          postId: data.postId,
          imageUrl: data.imageUrl,
          imageProvider: data.imageProvider,
          caption: data.caption,
          hashtags: data.hashtags,
          cta: data.cta,
          generatedPrompt: data.generatedPrompt,
        });
      })
      .catch((e) => toast.error((e as Error).message));
  }, [applyPost]);

  async function handleGenerate() {
    if (!topic.trim()) {
      toast.error("Add a prompt describing what the post should be about.");
      return;
    }
    if (!hasAccount) {
      toast.error(
        platform === "instagram"
          ? "Connect Instagram first to generate on-brand posts."
          : "Connect LinkedIn first to generate for this platform."
      );
      return;
    }

    setGenerating(true);
    const start = Date.now();
    try {
      const res = await fetch("/api/studio/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform,
          topic: topic.trim(),
          imageDirection: imageDirection.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.brandProfileMissing) {
          toast.warning(data.message ?? "Brand profile incomplete.");
        }
        throw new Error(data.error ?? data.message ?? "Generation failed.");
      }

      applyPost({
        postId: data.postId,
        imageUrl: data.imageUrl,
        imageProvider: data.imageProvider,
        caption: data.caption,
        hashtags: data.hashtags,
        cta: data.cta,
        generatedPrompt: data.generatedPrompt,
        brandTier: data.brandTier,
        warning: data.warning,
        brandProfileMissing: data.brandProfileMissing,
        message: data.message,
      });
      setEditPrompt("");
      setLatencyLabel(`${((Date.now() - start) / 1000).toFixed(1)}s`);

      if (data.warning) toast.warning(data.warning);
      if (data.brandProfileMissing && data.message) {
        toast.info(data.message);
      } else {
        toast.success("Post generated.");
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveDraft() {
    if (!result.postId) {
      toast.error("Generate a post first.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/studio/post", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postId: result.postId,
          caption: result.caption,
          hashtags: result.hashtags,
          cta: result.cta,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Save failed.");
      toast.success("Draft saved.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleEditImage() {
    if (!result.postId || !result.imageUrl) {
      toast.error("Generate an image first.");
      return;
    }
    if (!editPrompt.trim()) {
      toast.error("Describe how you want to change the image.");
      return;
    }

    setEditing(true);
    try {
      const res = await fetch("/api/studio/edit-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postId: result.postId,
          prompt: editPrompt.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Image edit failed.");
      setResult((prev) => ({ ...prev, imageUrl: data.imageUrl }));
      toast.success("Image updated.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEditing(false);
    }
  }

  async function handlePublish() {
    if (!result.postId) {
      toast.error("Generate a post first.");
      return;
    }
    if (!canPublish) {
      toast.error("Publishing is only available for Instagram.");
      return;
    }

    setPublishing(true);
    try {
      const res = await fetch("/api/studio/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postId: result.postId,
          caption: result.caption,
          hashtags: result.hashtags,
          cta: result.cta,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Publish failed.");
      toast.success("Published to Instagram.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setPublishing(false);
    }
  }

  async function handleScheduleSave() {
    if (!result.postId) return;
    setSaving(true);
    try {
      const res = await fetch("/api/studio/post", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postId: result.postId,
          caption: result.caption,
          hashtags: result.hashtags,
          cta: result.cta,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Save failed.");
      setScheduleOpen(true);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const hashtagsDisplay = result.hashtags.map((t) => (t.startsWith("#") ? t : `#${t}`)).join(" ");

  return (
    <div className="space-y-6">
      <div>
        <div className="text-sage text-xs uppercase tracking-[0.25em]">AI Studio</div>
        <h1 className="mt-1 font-display text-5xl">Write something. We&apos;ll do the rest.</h1>
      </div>

      <div className="grid lg:grid-cols-[1fr_1.3fr] gap-5">
        <div className="glass rounded-3xl p-6 space-y-5">
          <div>
            <Label className="text-xs uppercase tracking-wider text-ink/60">Platform</Label>
            <div className="mt-2 flex gap-2">
              <Pick
                active={platform === "instagram"}
                onClick={() => setPlatform("instagram")}
                icon={<FaInstagram className="h-4 w-4" />}
              >
                Instagram
              </Pick>
              <Pick
                active={platform === "linkedin"}
                onClick={() => setPlatform("linkedin")}
                icon={<FaLinkedin className="h-4 w-4" />}
              >
                LinkedIn
              </Pick>
            </div>
            {!hasAccount && (
              <p className="mt-2 text-xs text-amber-700/80">
                No {platform === "instagram" ? "Instagram" : "LinkedIn"} account connected.
                {platform === "instagram" ? (
                  <>
                    {" "}
                    <a href="/api/instagram/connect" className="underline">
                      Connect Instagram
                    </a>
                  </>
                ) : (
                  " LinkedIn publishing is not available yet — you can still generate and save drafts."
                )}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs uppercase tracking-wider text-ink/60">Prompt</Label>
            <Textarea
              rows={6}
              placeholder="What should this post be about? (Be brief — we'll bring the voice.)"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              disabled={generating}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs uppercase tracking-wider text-ink/60">Image direction</Label>
            <Textarea
              rows={3}
              placeholder="Optional. Mood, palette, subject."
              value={imageDirection}
              onChange={(e) => setImageDirection(e.target.value)}
              disabled={generating}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              className="rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90 flex-1"
              onClick={handleGenerate}
              disabled={generating || !hasAccount}
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {generating ? "Generating…" : "Generate"}
            </Button>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={handleSaveDraft}
              disabled={!hasResult || saving}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save draft
            </Button>
          </div>
        </div>

        <div className="glass rounded-3xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="font-display text-2xl">Result</div>
            {latencyLabel && (
              <div className="text-[11px] uppercase tracking-wider text-ink/40">
                Generated · {latencyLabel}
              </div>
            )}
          </div>

          {result.warning && (
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/80 px-4 py-3 text-sm text-amber-900">
              {result.warning}
            </div>
          )}
          {result.brandProfileMissing && result.message && (
            <div className="rounded-xl border border-sage/20 bg-cream-soft px-4 py-3 text-sm text-ink/70">
              {result.message}
            </div>
          )}

          <div className="rounded-2xl overflow-hidden">
            {generating && !result.imageUrl ? (
              <div className="aspect-[4/5] grid place-items-center bg-cream-soft text-ink/50">
                <div className="text-center space-y-2">
                  <Loader2 className="h-8 w-8 animate-spin mx-auto text-sage" />
                  <p className="text-sm">Creating your image and caption…</p>
                </div>
              </div>
            ) : (
              <ImgPlaceholder
                label="Generated image"
                prompt={result.generatedPrompt ?? "Generated post image"}
                width={1080}
                height={1350}
                className="!rounded-2xl"
                src={mediaUrl(result.imageUrl)}
              />
            )}
          </div>

          {/* AI image editing needs Gemini image quota; template images aren't edited with AI. */}
          {hasResult && result.imageUrl && !isTemplateImage && (
            <div className="space-y-2 -mt-1">
              <Label className="text-xs uppercase tracking-wider text-ink/60">
                Edit image
              </Label>
              <div className="flex gap-2">
                <Input
                  placeholder="e.g. warmer tones, more negative space, softer lighting"
                  value={editPrompt}
                  onChange={(e) => setEditPrompt(e.target.value)}
                  disabled={editing}
                  onKeyDown={(e) => e.key === "Enter" && handleEditImage()}
                />
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full shrink-0"
                  onClick={handleEditImage}
                  disabled={editing || !editPrompt.trim()}
                >
                  {editing ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Pencil className="h-3 w-3" />
                  )}
                  Edit
                </Button>
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-cream-soft p-5 space-y-4">
            <div className="space-y-1.5">
              <Label className="text-[11px] uppercase tracking-wider text-ink/50">Caption</Label>
              <Textarea
                rows={5}
                className="bg-background/60 border-0 resize-none text-sm leading-relaxed"
                placeholder="Your caption will appear here after generation."
                value={result.caption}
                onChange={(e) =>
                  setResult((prev) => ({ ...prev, caption: e.target.value }))
                }
                disabled={!hasResult}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] uppercase tracking-wider text-ink/50">Hashtags</Label>
              <Input
                className="bg-background/60 border-0 text-sm"
                placeholder="#brand #design"
                value={hashtagsDisplay}
                onChange={(e) => {
                  const tags = e.target.value
                    .split(/\s+/)
                    .map((t) => t.replace(/^#+/, "").trim())
                    .filter(Boolean);
                  setResult((prev) => ({ ...prev, hashtags: tags }));
                }}
                disabled={!hasResult}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] uppercase tracking-wider text-ink/50">CTA</Label>
              <Input
                className="bg-background/60 border-0 text-sm"
                placeholder="Ask a question or invite a reply…"
                value={result.cta}
                onChange={(e) =>
                  setResult((prev) => ({ ...prev, cta: e.target.value }))
                }
                disabled={!hasResult}
              />
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <Button
              variant="outline"
              className="rounded-full"
              onClick={handleSaveDraft}
              disabled={!hasResult || saving}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save draft
            </Button>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={handleScheduleSave}
              disabled={!hasResult || !canPublish || saving || !result.imageUrl}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CalendarClock className="h-4 w-4" />
              )}
              Schedule
            </Button>
            <Button
              className="rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90 flex-1"
              onClick={handlePublish}
              disabled={!hasResult || !canPublish || publishing}
              title={
                !canPublish
                  ? platform === "linkedin"
                    ? "LinkedIn publishing is not available yet"
                    : "Connect Instagram to publish"
                  : undefined
              }
            >
              {publishing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {publishing ? "Publishing…" : "Publish to Instagram"}
            </Button>
          </div>
        </div>
      </div>

      <SchedulePostDialog
        open={scheduleOpen}
        postId={result.postId || null}
        onClose={() => setScheduleOpen(false)}
        onScheduled={() => toast.success("Scheduled — it'll publish automatically.")}
      />
    </div>
  );
}

function Pick({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex-1 h-10 rounded-full flex items-center justify-center gap-2 text-sm transition",
        active ? "bg-sage-deep text-cream" : "bg-cream-soft text-ink/70 hover:bg-cream-soft/70"
      )}
    >
      {icon}
      {children}
    </button>
  );
}
