"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FaInstagram, FaLinkedin } from "react-icons/fa";
import { ImageIcon, Loader2, Upload, X } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Platform = "instagram" | "linkedin";

interface ConnectedAccount {
  id: string;
  platform: string;
  username: string | null;
}

function parseHashtags(input: string): string[] {
  return input
    .split(/[,\s]+/)
    .map((t) => t.replace(/^#+/, "").trim())
    .filter(Boolean);
}

function minScheduleValue(): string {
  const d = new Date(Date.now() + 5 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function UploadPostDialog({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);

  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [platform, setPlatform] = useState<Platform>("instagram");

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [hashtagInput, setHashtagInput] = useState("");
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [cta, setCta] = useState("");
  const [scheduleFor, setScheduleFor] = useState("");
  const [saving, setSaving] = useState(false);

  const selectedAccount = accounts.find(
    (a) => a.platform.toLowerCase() === platform
  );
  const canPublishInstagram = platform === "instagram" && Boolean(selectedAccount);

  useEffect(() => {
    if (!open) return;
    setLoadingAccounts(true);
    fetch("/api/onboarding/accounts")
      .then((r) => r.json())
      .then((d) => setAccounts(d.accounts ?? []))
      .catch(() => toast.error("Could not load connected accounts."))
      .finally(() => setLoadingAccounts(false));
  }, [open]);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const reset = () => {
    setFile(null);
    setPreviewUrl(null);
    setCaption("");
    setHashtagInput("");
    setHashtags([]);
    setCta("");
    setScheduleFor("");
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleClose = () => {
    if (saving) return;
    reset();
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;

    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(picked.type)) {
      toast.error("Only PNG, JPG, and WEBP images are accepted.");
      return;
    }
    if (picked.size > 10 * 1024 * 1024) {
      toast.error("Image must be smaller than 10 MB.");
      return;
    }
    setFile(picked);
  };

  const commitHashtagInput = () => {
    const parsed = parseHashtags(hashtagInput);
    if (parsed.length === 0) return;
    setHashtags((prev) => Array.from(new Set([...prev, ...parsed])));
    setHashtagInput("");
  };

  const removeHashtag = (tag: string) => {
    setHashtags((prev) => prev.filter((t) => t !== tag));
  };

  const uploadImage = async (): Promise<string> => {
    if (!file) throw new Error("Choose an image first.");

    const res = await fetch("/api/upload/post-image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contentType: file.type, size: file.size }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Failed to get upload URL.");

    const up = await fetch(data.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file,
    });
    if (!up.ok) throw new Error("Image upload failed.");

    return data.publicUrl as string;
  };

  const savePost = async (mode: "draft" | "publish" | "schedule") => {
    if (!file) {
      toast.error("Choose an image to upload.");
      return;
    }
    if (!selectedAccount) {
      toast.error(
        `Connect ${platform === "instagram" ? "Instagram" : "LinkedIn"} first.`
      );
      return;
    }
    if (!caption.trim()) {
      toast.error("Add a caption.");
      return;
    }
    if (mode === "schedule" && !scheduleFor) {
      toast.error("Pick a date and time to schedule.");
      return;
    }
    if (mode === "schedule" && new Date(scheduleFor).getTime() <= Date.now()) {
      toast.error("Scheduled time must be in the future.");
      return;
    }
    if ((mode === "publish" || mode === "schedule") && !canPublishInstagram) {
      toast.error("Publishing and scheduling are only available for Instagram.");
      return;
    }

    setSaving(true);
    try {
      const imageUrl = await uploadImage();

      const createRes = await fetch("/api/posts/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: selectedAccount.id,
          imageUrl,
          caption: caption.trim(),
          hashtags,
          cta: cta.trim() || undefined,
        }),
      });
      const created = await createRes.json();
      if (!createRes.ok) {
        throw new Error(created.error ?? "Failed to save post.");
      }

      if (mode === "draft") {
        toast.success("Saved as draft.");
        reset();
        onSaved();
        onClose();
        return;
      }

      if (mode === "publish") {
        const pubRes = await fetch(
          `/api/posts/${created.postId}/publish-now`,
          { method: "POST" }
        );
        const pub = await pubRes.json();
        if (!pubRes.ok) throw new Error(pub.error ?? "Publish failed.");
        toast.success("Published to Instagram.");
      } else {
        const schedRes = await fetch(
          `/api/posts/${created.postId}/schedule`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ scheduledFor: new Date(scheduleFor).toISOString() }),
          }
        );
        const sched = await schedRes.json();
        if (!schedRes.ok) throw new Error(sched.error ?? "Schedule failed.");
        toast.success("Scheduled — it'll publish automatically.");
      }

      reset();
      onSaved();
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Upload post</DialogTitle>
          <DialogDescription>
            Add your own image, caption, and tags. Save as draft or publish when ready.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label className="text-xs uppercase tracking-wider text-ink/60">
              Platform
            </Label>
            <div className="mt-2 flex gap-2">
              <PlatformPick
                active={platform === "instagram"}
                onClick={() => setPlatform("instagram")}
                icon={<FaInstagram className="h-4 w-4" />}
              >
                Instagram
              </PlatformPick>
              <PlatformPick
                active={platform === "linkedin"}
                onClick={() => setPlatform("linkedin")}
                icon={<FaLinkedin className="h-4 w-4" />}
              >
                LinkedIn
              </PlatformPick>
            </div>
            {loadingAccounts ? (
              <p className="mt-2 text-xs text-ink/50">Loading accounts…</p>
            ) : !selectedAccount ? (
              <p className="mt-2 text-xs text-amber-700/80">
                No {platform} account connected.{" "}
                {platform === "instagram" && (
                  <a href="/api/instagram/connect" className="underline">
                    Connect Instagram
                  </a>
                )}
              </p>
            ) : (
              <p className="mt-2 text-xs text-ink/50">
                @{selectedAccount.username ?? "connected"}
              </p>
            )}
          </div>

          <div>
            <Label className="text-xs uppercase tracking-wider text-ink/60">
              Image
            </Label>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleFileChange}
            />
            {previewUrl ? (
              <div className="mt-2 relative aspect-square rounded-xl overflow-hidden border border-border/60">
                <img
                  src={previewUrl}
                  alt="Preview"
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setFile(null);
                    if (fileRef.current) fileRef.current.value = "";
                  }}
                  className="absolute top-2 right-2 h-8 w-8 grid place-items-center rounded-full bg-black/50 text-white hover:bg-black/70 transition"
                  aria-label="Remove image"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="mt-2 w-full aspect-video rounded-xl border-2 border-dashed border-border/70 bg-cream-soft/40 hover:bg-cream-soft/70 transition grid place-items-center gap-2 text-ink/50"
              >
                <ImageIcon className="h-8 w-8" />
                <span className="text-sm">Click to choose an image</span>
                <span className="text-xs">PNG, JPG, or WEBP · max 10 MB</span>
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Caption</Label>
            <Textarea
              rows={3}
              placeholder="Write your caption…"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              disabled={saving}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Hashtags</Label>
            <Input
              placeholder="Type tags, press Enter (e.g. fashion style)"
              value={hashtagInput}
              onChange={(e) => setHashtagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  commitHashtagInput();
                }
              }}
              onBlur={commitHashtagInput}
              disabled={saving}
            />
            {hashtags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {hashtags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sage/10 text-sage-deep text-xs"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => removeHashtag(tag)}
                      className="hover:text-destructive"
                      aria-label={`Remove ${tag}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Call to action (optional)</Label>
            <Input
              placeholder="e.g. Link in bio"
              value={cta}
              onChange={(e) => setCta(e.target.value)}
              disabled={saving}
            />
          </div>

          {canPublishInstagram && (
            <div className="space-y-1.5">
              <Label>Schedule for later (optional)</Label>
              <Input
                type="datetime-local"
                min={minScheduleValue()}
                value={scheduleFor}
                onChange={(e) => setScheduleFor(e.target.value)}
                disabled={saving}
              />
              <p className="text-[11px] text-ink/45">
                Leave empty to save as draft or publish immediately.
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button
            variant="outline"
            className="rounded-full"
            onClick={handleClose}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            variant="outline"
            className="rounded-full"
            onClick={() => savePost("draft")}
            disabled={saving || !selectedAccount}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            Save draft
          </Button>
          {canPublishInstagram && (
            <>
              {scheduleFor ? (
                <Button
                  className="rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90"
                  onClick={() => savePost("schedule")}
                  disabled={saving}
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Schedule
                </Button>
              ) : (
                <Button
                  className="rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90"
                  onClick={() => savePost("publish")}
                  disabled={saving}
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Publish now
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PlatformPick({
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
        "flex-1 h-10 rounded-xl text-sm flex items-center justify-center gap-2 border transition",
        active
          ? "bg-sage-deep text-cream border-sage-deep"
          : "bg-background border-border/60 text-ink/70 hover:bg-cream-soft"
      )}
    >
      {icon}
      {children}
    </button>
  );
}
