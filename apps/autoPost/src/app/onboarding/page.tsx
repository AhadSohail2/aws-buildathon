"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useRef, Suspense } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { BrandMark } from "@/components/brand-mark";
import { Check, Sparkles, Upload, Loader2, AlertCircle, RefreshCw, X, Plus, Info, Zap, Bell, FileText, ChevronsUpDown } from "lucide-react";
import { FaInstagram } from "react-icons/fa";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { toast } from "sonner";
import { mediaUrl } from "@/lib/media-url";
import { platformLoginUrl } from "@/lib/app-url";

const STEPS = ["Brand", "Connect", "Analyzing", "Review", "Schedule", "Approval"];

// ─── Step mapping ────────────────────────────────────────────────────────────
// DB step 1 → UI 0 (Brand)
// DB step 2 → UI 1 (Connect Instagram)
// DB step 3 → UI 2 (Analyzing)
// DB step 4 → UI 3 (Review)
// DB step 5 → UI 4 (Posting Schedule)
// DB step 6 → UI 5 (Approval Mode)
// DB step 7 → onboarding complete (isFinalized)

function OnboardingInner() {
  const [step, setStep] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const nav = useRouter();
  const params = useSearchParams();

  useEffect(() => {
    const igError = params.get("ig_error");
    const igConnected = params.get("ig_connected");
    if (igError) {
      const msgs: Record<string, string> = {
        no_ig_business_account: "No Instagram Business/Creator account was shared. Click Connect again and select your Instagram account (and its business portfolio) in the Meta login window.",
        invalid_state: "The connection request expired or didn't match. Please click Connect again.",
        token_exchange_failed: "Could not complete Instagram connection. Please try again.",
        profile_fetch_failed: "Connected, but we couldn't read your Instagram profile. Please ensure it's a Business/Creator account and try again.",
        missing_code: "Instagram authorization was cancelled or failed.",
        server_misconfigured: "Server configuration error. Contact support.",
        unexpected_error: "An unexpected error occurred. Please try again.",
      };
      toast.error(msgs[igError] || igError);
    }
    if (igConnected) {
      toast.success("Instagram connected! Analyzing your posts...");
    }
  }, [params]);

  useEffect(() => {
    fetch("/api/user/onboarding-status")
      .then((r) => {
        if (!r.ok && r.status === 401) { window.location.assign(platformLoginUrl("/onboarding")); throw new Error("401"); }
        return r.json();
      })
      .then((data) => {
        if (data.completed) { nav.push("/dashboard"); return; }
        const dbStep = data.step || 1;
        const uiStep = Math.max(0, Math.min(5, dbStep - 1));
        setStep(uiStep);
      })
      .catch((e) => { if (e.message !== "401") console.error(e); })
      .finally(() => setLoading(false));
  }, [nav]);

  if (loading || step === null) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-sage-deep" />
      </div>
    );
  }

  const goTo = (n: number) => { setStep(n); window.scrollTo({ top: 0, behavior: "smooth" }); };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between">
          <Link href="/"><BrandMark /></Link>
          <div className="text-xs text-ink/50">Setup in progress</div>
        </div>

        {/* Progress bar */}
        <div className="mt-10 flex items-center gap-2">
          {STEPS.map((s, i) => (
            <div key={s} className="flex-1">
              <div className={cn("h-1 rounded-full transition", i <= step ? "bg-sage-deep" : "bg-border")} />
              <div className={cn("mt-2 text-[10px] uppercase tracking-wider hidden sm:block", i === step ? "text-sage-deep font-bold" : "text-ink/40")}>{s}</div>
            </div>
          ))}
        </div>

        <div className="mt-10 glass rounded-3xl p-8 md:p-12 min-h-[420px]">
          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.25 }}>
              {step === 0 && <StepBrand onNext={() => goTo(1)} />}
              {step === 1 && <StepConnect onSkip={() => nav.push("/dashboard")} />}
              {step === 2 && <StepAnalyzing onNext={() => goTo(3)} />}
              {step === 3 && <StepReview onNext={() => goTo(4)} />}
              {step === 4 && <StepSchedule onNext={() => goTo(5)} />}
              {step === 5 && <StepApproval onNext={() => nav.push("/dashboard")} />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

export default function Onboarding() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-sage-deep" /></div>}>
      <OnboardingInner />
    </Suspense>
  );
}

// ─── Header helper ────────────────────────────────────────────────────────────
function H({ k, t, s }: { k: string; t: string; s: string }) {
  return (
    <div>
      <div className="text-sage text-xs uppercase tracking-[0.25em]">{k}</div>
      <h2 className="mt-3 font-display text-4xl">{t}</h2>
      <p className="mt-2 text-ink/60 text-sm">{s}</p>
    </div>
  );
}

// ─── Step 1: Brand ────────────────────────────────────────────────────────────
function StepBrand({ onNext }: { onNext: () => void }) {
  const [brandName, setBrandName] = useState("");
  const [niche, setNiche] = useState("");
  const [customNiche, setCustomNiche] = useState("");
  const [globalTone, setGlobalTone] = useState("");
  const [brandDescription, setBrandDescription] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await fetch("/api/upload/logo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contentType: file.type, size: file.size }) });
      const data = await res.json();
      if (!res.ok) { toast.error(data.error || "Failed to get upload URL"); return; }
      const up = await fetch(data.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
      if (!up.ok) { toast.error("Upload failed"); return; }
      setLogoUrl(data.publicUrl);
      toast.success("Logo uploaded");
    } catch { toast.error("Upload error"); } finally { setUploading(false); }
  };

  const submit = async () => {
    if (!brandName || !niche || !globalTone || (niche === "Other" && !customNiche)) {
      toast.error("Please fill in all required fields."); return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/onboarding/brand", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandName, brandDescription, niche: niche === "Other" ? `Other: ${customNiche}` : niche, globalTone, logoUrl }),
      });
      if (res.ok) onNext(); else toast.error("Failed to save brand info");
    } catch { toast.error("An error occurred"); } finally { setSaving(false); }
  };

  return (
    <div className="space-y-6">
      <H k="01 · Brand" t="What's your brand called?" s="Just the basics — we'll learn the rest from your Instagram posts." />
      <div className="grid md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label>Brand name *</Label>
          <Input placeholder="e.g. Build With Wasif" value={brandName} onChange={(e) => setBrandName(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>Logo (optional)</Label>
          <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" ref={fileRef} onChange={handleLogo} />
          <div className="flex items-center gap-3">
            <Button variant="outline" className="w-full justify-start text-ink/60 font-normal" onClick={() => fileRef.current?.click()} disabled={uploading}>
              {uploading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
              {logoUrl ? "Change Logo" : "Upload PNG or SVG"}
            </Button>
            {logoUrl && <div className="h-10 w-10 shrink-0 rounded-md overflow-hidden bg-cream-soft border border-border"><img src={mediaUrl(logoUrl)} alt="Logo" className="max-h-full max-w-full object-contain" /></div>}
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>Niche *</Label>
          <Select value={niche} onValueChange={setNiche}>
            <SelectTrigger><SelectValue placeholder="Select a niche" /></SelectTrigger>
            <SelectContent>{["Technology","Marketing","Finance","Fitness","Education","SaaS","Business","AI","Other"].map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent>
          </Select>
          {niche === "Other" && <Input className="mt-2" placeholder="Describe your niche" value={customNiche} onChange={(e) => setCustomNiche(e.target.value)} />}
        </div>
        <div className="space-y-1.5">
          <Label>Preferred Tone *</Label>
          <Select value={globalTone} onValueChange={setGlobalTone}>
            <SelectTrigger><SelectValue placeholder="Select tone" /></SelectTrigger>
            <SelectContent>{["Professional","Casual","Educational","Inspirational","Friendly","Corporate"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="md:col-span-2 space-y-1.5">
          <Label>Brand description (encouraged)</Label>
          <Textarea rows={3} placeholder="I help early-stage founders build SaaS products..." value={brandDescription} onChange={(e) => setBrandDescription(e.target.value)} maxLength={500} />
          <div className="text-xs text-right text-ink/50">{brandDescription.length}/500</div>
        </div>
      </div>
      <div className="pt-4 flex justify-end">
        <Button disabled={saving || uploading} onClick={submit} className="rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90 px-6">
          {saving ? "Saving..." : "Continue"}
        </Button>
      </div>
    </div>
  );
}

// ─── Step 2: Connect Instagram ────────────────────────────────────────────────
function StepConnect({ onSkip }: { onSkip: () => void }) {
  const [skipping, setSkipping] = useState(false);

  // Finish onboarding without a connected account. Analysis, schedule and
  // approval mode are per-account, so there is nothing more to set up yet.
  const skip = async () => {
    setSkipping(true);
    try {
      const res = await fetch("/api/onboarding/complete", { method: "POST" });
      if (res.ok) onSkip();
      else toast.error("Couldn't skip this step. Please try again.");
    } catch { toast.error("An error occurred"); } finally { setSkipping(false); }
  };

  return (
    <div className="space-y-8">
      <H k="02 · Connect" t="Connect your Instagram" s="We need access to read your posts for analysis and to publish content on your behalf." />

      {/* Instagram card */}
      <div className="rounded-2xl border border-border bg-cream-soft p-6 flex items-center gap-5">
        <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-pink-500 via-red-500 to-orange-400 flex items-center justify-center text-white shadow-lg flex-shrink-0">
          <FaInstagram className="h-7 w-7" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-ink text-lg">Instagram Business</div>
          <div className="text-sm text-ink/60 mt-0.5">Read posts · Publish content · View insights</div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {["instagram_basic","instagram_content_publish","instagram_manage_insights"].map((s) => (
              <span key={s} className="text-[10px] px-2 py-0.5 rounded-full bg-ink/8 text-ink/60 font-mono border border-border">{s}</span>
            ))}
          </div>
        </div>
        <Button
          onClick={() => { window.location.href = "/api/instagram/connect"; }}
          className="rounded-full bg-gradient-to-r from-pink-500 to-orange-400 text-white hover:opacity-90 px-6 flex-shrink-0 shadow"
        >
          Connect
        </Button>
      </div>

      {/* LinkedIn coming soon */}
      <div className="rounded-2xl border border-dashed border-border p-6 flex items-center gap-5 opacity-50">
        <div className="h-14 w-14 rounded-2xl bg-blue-600 flex items-center justify-center text-white flex-shrink-0">
          <svg className="h-7 w-7" fill="currentColor" viewBox="0 0 24 24"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
        </div>
        <div className="flex-1">
          <div className="font-semibold text-ink text-lg flex items-center gap-2">
            LinkedIn
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-ink/10 text-ink/60 font-medium">Coming Soon</span>
          </div>
          <div className="text-sm text-ink/60 mt-0.5">LinkedIn analysis and publishing — coming in the next update.</div>
        </div>
        <Button disabled className="rounded-full px-6">Connect</Button>
      </div>

      <p className="text-xs text-ink/40 text-center">
        You'll be redirected to Meta to authorize access. We never store your password. <br/>
        Your account must be an <strong>Instagram Business or Creator account</strong> linked to a Facebook Page.
      </p>

      <div className="text-center">
        <Button variant="ghost" onClick={skip} disabled={skipping} className="rounded-full text-ink/60">
          {skipping ? "Skipping…" : "Skip for now"}
        </Button>
        <p className="text-xs text-ink/40 mt-1">You can connect Instagram later from Settings.</p>
      </div>
    </div>
  );
}

// ─── Step 3: Analyzing ────────────────────────────────────────────────────────
const LOADING_TEXTS = [
  "Fetching your recent posts...",
  "Reading your caption style...",
  "Detecting your brand tone...",
  "Analyzing your visual patterns...",
  "Understanding your content pillars...",
  "Building your brand profile...",
];

function StepAnalyzing({ onNext }: { onNext: () => void }) {
  const [jobId, setJobId] = useState<string | null>(null);
  const [textIdx, setTextIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);

  // Auto-start analysis
  useEffect(() => {
    if (started) return;
    setStarted(true);
    fetch("/api/instagram/start-analysis", { method: "POST" })
      .then((r) => r.json())
      .then((d) => { if (d.jobId) setJobId(d.jobId); else setError(d.error || "Failed to start analysis"); })
      .catch(() => setError("Failed to start analysis. Please try again."));
  }, [started]);

  // Rotate loading text
  useEffect(() => {
    if (!jobId || error) return;
    const t = setInterval(() => setTextIdx((p) => (p + 1) % LOADING_TEXTS.length), 2500);
    return () => clearInterval(t);
  }, [jobId, error]);

  // Poll job status
  useEffect(() => {
    if (!jobId) return;
    const poll = setInterval(async () => {
      try {
        const r = await fetch(`/api/instagram/analysis-status?jobId=${jobId}`);
        const d = await r.json();
        if (d.status === "complete") { clearInterval(poll); onNext(); }
        else if (d.status === "failed") { clearInterval(poll); setError(d.error || "Analysis failed."); }
      } catch { /* retry next tick */ }
    }, 2000);
    return () => clearInterval(poll);
  }, [jobId, onNext]);

  if (error) {
    return (
      <div className="space-y-6 flex flex-col items-center justify-center py-12 text-center">
        <div className="h-16 w-16 rounded-full bg-red-50 flex items-center justify-center">
          <AlertCircle className="h-8 w-8 text-red-500" />
        </div>
        <div>
          <h3 className="text-xl font-display text-ink">Analysis failed</h3>
          <p className="text-sm text-ink/60 mt-2 max-w-sm mx-auto">{error}</p>
        </div>
        <Button onClick={() => { setError(null); setStarted(false); setJobId(null); }} variant="outline" className="rounded-full gap-2">
          <RefreshCw className="h-4 w-4" /> Try Again
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-16 space-y-8 text-center">
      <div className="relative">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
          className="h-24 w-24 rounded-full border-4 border-sage-deep/20 border-t-sage-deep"
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <FaInstagram className="h-8 w-8 text-pink-500" />
        </div>
      </div>
      <div className="space-y-2">
        <h3 className="text-2xl font-display text-ink">Analyzing your Instagram</h3>
        <AnimatePresence mode="wait">
          <motion.p key={textIdx} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="text-sm text-ink/60">
            {LOADING_TEXTS[textIdx]}
          </motion.p>
        </AnimatePresence>
        <p className="text-xs text-ink/40 mt-3">This takes about 15–30 seconds</p>
      </div>
    </div>
  );
}

// ─── Step 4: Review ────────────────────────────────────────────────────────────
type BrandColor = { hex: string; role: string; source: string };

const CONFIDENCE_META: Record<string, { label: string; cls: string }> = {
  high: { label: "High confidence", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  medium: { label: "Medium confidence", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  low: { label: "Low confidence", cls: "bg-ink/5 text-ink/60 border-border" },
};

function StepReview({ onNext }: { onNext: () => void }) {
  const [username, setUsername] = useState<string | null>(null);
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [feedGridUrl, setFeedGridUrl] = useState<string | null>(null);

  const [aiSummary, setAiSummary] = useState("");
  const [visualStyle, setVisualStyle] = useState("");
  const [brandColors, setBrandColors] = useState<BrandColor[]>([]);
  const [colorConfidence, setColorConfidence] = useState<string>("low");
  const [colorAnalysisNote, setColorAnalysisNote] = useState("");
  const [designElements, setDesignElements] = useState<string[]>([]);
  const [contentStyles, setContentStyles] = useState<string[]>([]);
  const [commonHashtags, setCommonHashtags] = useState<string[]>([]);
  const [inferredTone, setInferredTone] = useState("");
  const [audienceType, setAudienceType] = useState("");
  const [captionStyle, setCaptionStyle] = useState("");
  const [ctaStyle, setCtaStyle] = useState("");
  const [postingFrequency, setPostingFrequency] = useState("");

  const [fetching, setFetching] = useState(true);
  const [saving, setSaving] = useState(false);

  const styleOptions = ["Educational","Storytelling","Opinion Based","Tutorials","Thought Leadership","Behind The Scenes","Case Studies","How-To Guides"];
  const togglePillar = (s: string) => setContentStyles((p) => p.includes(s) ? p.filter((x) => x !== s) : [...p, s]);

  useEffect(() => {
    fetch("/api/user/brand-profile").then((r) => r.json()).then((d) => {
      const p = d.profile || {};
      const a = d.analysis || {};
      const acc = d.account || {};
      setUsername(acc.username || null);
      setProfileImage(acc.profileImage || null);
      setFeedGridUrl(a.feedGridUrl || null);

      setAiSummary(p.aiSummary || a.analysisSummary || "");
      setVisualStyle(p.visualStyle || a.visualStyle || "");
      setBrandColors(Array.isArray(a.brandColors) ? a.brandColors : []);
      setColorConfidence(a.colorConfidence || p.colorConfidence || "low");
      setColorAnalysisNote(a.colorAnalysisNote || "");
      setDesignElements(Array.isArray(a.designElements) ? a.designElements : []);
      setContentStyles(Array.isArray(p.contentStyles) ? p.contentStyles : (Array.isArray(a.contentPillars) ? a.contentPillars : []));
      setCommonHashtags(Array.isArray(a.commonHashtags) ? a.commonHashtags : []);
      setInferredTone(a.inferredTone || "");
      setAudienceType(a.audienceType || "");
      setCaptionStyle(a.captionStyle || "");
      setCtaStyle(a.ctaStyle || "");
      setPostingFrequency(a.postingFrequency || "");
    }).catch(console.error).finally(() => setFetching(false));
  }, []);

  const updateColor = (i: number, hex: string) =>
    setBrandColors((p) => p.map((c, idx) => idx === i ? { ...c, hex } : c));
  const removeColor = (i: number) =>
    setBrandColors((p) => p.filter((_, idx) => idx !== i));
  const addColor = () =>
    setBrandColors((p) => [...p, { hex: "#000000", role: p.length === 0 ? "primary" : "accent", source: "manually added" }]);
  const removeHashtag = (i: number) =>
    setCommonHashtags((p) => p.filter((_, idx) => idx !== i));

  const submit = async () => {
    setSaving(true);
    try {
      const primaryColor = brandColors[0]?.hex ?? null;
      const secondaryColor = brandColors[1]?.hex ?? null;
      await fetch("/api/onboarding/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aiSummary, visualStyle, primaryColor, secondaryColor,
          colorConfidence, brandColors, colorAnalysisNote, designElements,
          contentStyles, commonHashtags, inferredTone, audienceType,
          captionStyle, ctaStyle, postingFrequency,
        }),
      });
      onNext();
    } catch { toast.error("Failed to save"); } finally { setSaving(false); }
  };

  if (fetching) return <div className="flex justify-center items-center h-64"><Loader2 className="h-8 w-8 animate-spin text-sage-deep" /></div>;

  const noColors = brandColors.length === 0 || colorConfidence === "low";
  const conf = CONFIDENCE_META[colorConfidence] || CONFIDENCE_META.low;

  return (
    <div className="space-y-6">
      <H k="04 · Review" t="Here's what we learned." s="Review everything we found and fix anything that's wrong before continuing." />

      <div className="flex items-center gap-2 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5">
        <Check className="h-4 w-4 flex-shrink-0" />
        Analysis complete{username ? <> for <strong>@{username}</strong></> : ""} — review and edit below.
      </div>

      {/* Analyzed account + feed grid */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-cream-soft p-5 space-y-3">
          <Label>Analyzed account</Label>
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-full overflow-hidden bg-gradient-to-br from-pink-500 to-orange-400 flex items-center justify-center text-white flex-shrink-0">
              {profileImage ? <img src={profileImage} alt="" className="h-full w-full object-cover" /> : <FaInstagram className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-ink truncate">@{username || "your account"}</div>
              <div className="text-xs text-ink/50">Instagram Business</div>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-cream-soft p-5 space-y-3">
          <Label>Feed we analyzed</Label>
          {feedGridUrl ? (
            <img src={mediaUrl(feedGridUrl)} alt="Analyzed feed grid" className="w-full rounded-xl border border-border" />
          ) : (
            <div className="text-xs text-ink/50 flex items-center gap-2 py-6 justify-center text-center">
              <Info className="h-4 w-4" /> Not enough image posts to build a feed preview.
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl bg-cream-soft p-6 space-y-6">
        {/* Brand colors */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>Brand Colors</Label>
            <span className={cn("text-[10px] px-2 py-0.5 rounded-full border font-medium", conf.cls)}>{conf.label}</span>
          </div>
          {noColors ? (
            <div className="rounded-xl border border-dashed border-border bg-white p-4 text-sm text-ink/60 flex items-start gap-2">
              <Info className="h-4 w-4 mt-0.5 flex-shrink-0 text-ink/40" />
              <div>
                {colorAnalysisNote || "Content wasn't enough to determine a brand color."} You can add your brand colors manually below.
              </div>
            </div>
          ) : (
            <p className="text-xs text-ink/50">{colorAnalysisNote}</p>
          )}
          <div className="space-y-2">
            {brandColors.map((c, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="color" value={c.hex} onChange={(e) => updateColor(i, e.target.value)} className="h-10 w-12 cursor-pointer rounded-md border bg-white flex-shrink-0" />
                <Input value={c.hex} onChange={(e) => updateColor(i, e.target.value)} className="font-mono uppercase bg-white w-32" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-ink capitalize">{c.role}</div>
                  <div className="text-[11px] text-ink/50 truncate">{c.source}</div>
                </div>
                <button onClick={() => removeColor(i)} className="text-ink/40 hover:text-destructive transition p-1"><X className="h-4 w-4" /></button>
              </div>
            ))}
            <button onClick={addColor} className="text-xs px-3 py-1.5 rounded-full border border-dashed border-sage/40 text-sage-deep hover:bg-sage/5 inline-flex items-center gap-1"><Plus className="h-3 w-3" /> Add color</button>
          </div>
        </div>

        {/* Detected design elements */}
        {designElements.length > 0 && (
          <div className="space-y-2">
            <Label>Detected Design Elements</Label>
            <div className="flex flex-wrap gap-1.5">
              {designElements.map((d, i) => (
                <span key={i} className="text-xs px-2.5 py-1 rounded-full bg-white border border-border text-ink/70">{d}</span>
              ))}
            </div>
          </div>
        )}

        {/* Visual style */}
        <div className="space-y-3">
          <Label>Visual Style</Label>
          <div className="grid grid-cols-3 gap-2">
            {["Modern","Minimal","Corporate","Luxury","Startup","Creative","Bold & Bright","Editorial","Earthy"].map((s) => (
              <div key={s} onClick={() => setVisualStyle(s)} className={cn("border rounded-xl p-3 cursor-pointer transition text-center bg-white text-xs font-medium", visualStyle === s ? "border-sage-deep bg-sage/5" : "border-border hover:border-ink/20")}>{s}</div>
            ))}
          </div>
        </div>

        {/* AI summary */}
        <div className="space-y-2">
          <Label>AI Brand Voice Summary</Label>
          <Textarea rows={3} value={aiSummary} onChange={(e) => setAiSummary(e.target.value)} placeholder="Describe your brand voice for better AI output..." className="bg-white" />
        </div>

        {/* Voice fields */}
        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Tone</Label>
            <Input value={inferredTone} onChange={(e) => setInferredTone(e.target.value)} placeholder="e.g. Educational & Conversational" className="bg-white" />
          </div>
          <div className="space-y-1.5">
            <Label>Audience</Label>
            <Input value={audienceType} onChange={(e) => setAudienceType(e.target.value)} placeholder="e.g. Tech entrepreneurs" className="bg-white" />
          </div>
          <div className="space-y-1.5">
            <Label>Caption Style</Label>
            <Input value={captionStyle} onChange={(e) => setCaptionStyle(e.target.value)} placeholder="e.g. Short punchy" className="bg-white" />
          </div>
          <div className="space-y-1.5">
            <Label>CTA Style</Label>
            <Input value={ctaStyle} onChange={(e) => setCtaStyle(e.target.value)} placeholder="e.g. Question-based" className="bg-white" />
          </div>
          <div className="space-y-1.5">
            <Label>Posting Frequency</Label>
            <Input value={postingFrequency} onChange={(e) => setPostingFrequency(e.target.value)} placeholder="e.g. 3x/week" className="bg-white" />
          </div>
        </div>

        {/* Content pillars */}
        <div className="space-y-2">
          <Label>Content Pillars</Label>
          <div className="flex flex-wrap gap-2">
            {Array.from(new Set([...styleOptions, ...contentStyles])).map((s) => (
              <button key={s} onClick={() => togglePillar(s)} className={cn("px-3 py-1.5 rounded-full text-xs transition border", contentStyles.includes(s) ? "bg-sage-deep text-cream border-sage-deep" : "bg-white border-border hover:border-ink/30")}>{s}</button>
            ))}
          </div>
        </div>

        {/* Common hashtags */}
        {commonHashtags.length > 0 && (
          <div className="space-y-2">
            <Label>Common Hashtags</Label>
            <div className="flex flex-wrap gap-1.5">
              {commonHashtags.map((h, i) => (
                <span key={i} className="group inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-white border border-border text-ink/70">
                  #{h.replace(/^#/, "")}
                  <button onClick={() => removeHashtag(i)} className="opacity-0 group-hover:opacity-100 text-ink/40 hover:text-destructive transition"><X className="h-3 w-3" /></button>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="pt-2 flex justify-end">
        <Button disabled={saving} onClick={submit} className="rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90 px-8">
          {saving ? "Saving..." : <>Looks Good — Continue <Sparkles className="ml-2 h-4 w-4" /></>}
        </Button>
      </div>
    </div>
  );
}

// ─── Shared: connected accounts ───────────────────────────────────────────────
type ConnectedAccount = {
  id: string;
  platform: string;
  username: string | null;
  displayName: string | null;
  profileImage: string | null;
  schedules: { dayOfWeek: number; scheduledTime: string; timezone: string | null; isActive: boolean }[];
  settings: { approvalMode: string; waitDurationMinutes: number | null; notificationEmail: string | null } | null;
};

function AccountCardHeader({ acc }: { acc: ConnectedAccount }) {
  return (
    <div className="flex items-center gap-3">
      <div className="h-10 w-10 rounded-full overflow-hidden bg-gradient-to-br from-pink-500 to-orange-400 flex items-center justify-center text-white flex-shrink-0">
        {acc.profileImage ? <img src={acc.profileImage} alt="" className="h-full w-full object-cover" /> : <FaInstagram className="h-5 w-5" />}
      </div>
      <div className="min-w-0">
        <div className="font-semibold text-ink truncate">@{acc.username || "your account"}</div>
        <div className="text-xs text-ink/50 capitalize">{acc.platform.toLowerCase()}</div>
      </div>
    </div>
  );
}

function NoAccountsCard({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-cream-soft p-6 text-sm text-ink/60 flex items-start gap-3">
      <Info className="h-5 w-5 mt-0.5 flex-shrink-0 text-ink/40" />
      <div>{message}</div>
    </div>
  );
}

// ─── Timezone combobox ────────────────────────────────────────────────────────
const FALLBACK_TIMEZONES = ["UTC", "Asia/Karachi", "America/New_York", "America/Los_Angeles", "Europe/London", "Europe/Berlin", "Asia/Dubai", "Asia/Kolkata", "Asia/Singapore", "Australia/Sydney"];

function getTimezones(): string[] {
  try {
    const fn = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
    if (typeof fn === "function") {
      const list = fn("timeZone");
      if (Array.isArray(list) && list.length > 0) return list;
    }
  } catch { /* fall through */ }
  return FALLBACK_TIMEZONES;
}

function TimezoneCombobox({ value, onChange }: { value: string; onChange: (tz: string) => void }) {
  const [open, setOpen] = useState(false);
  const [zones] = useState<string[]>(() => getTimezones());
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" aria-expanded={open} className="w-full justify-between font-normal bg-white">
          <span className="truncate">{value || "Select timezone"}</span>
          <ChevronsUpDown className="h-4 w-4 opacity-50 flex-shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
        <Command>
          <CommandInput placeholder="Search timezone..." />
          <CommandList>
            <CommandEmpty>No timezone found.</CommandEmpty>
            <CommandGroup>
              {zones.map((tz) => (
                <CommandItem key={tz} value={tz} onSelect={() => { onChange(tz); setOpen(false); }}>
                  <Check className={cn("mr-2 h-4 w-4", value === tz ? "opacity-100" : "opacity-0")} />
                  {tz}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

// ─── Step 5: Posting Schedule ─────────────────────────────────────────────────
// Day values follow JS Date.getDay(): 0 = Sunday ... 6 = Saturday.
const DAYS: { label: string; value: number }[] = [
  { label: "Mon", value: 1 }, { label: "Tue", value: 2 }, { label: "Wed", value: 3 },
  { label: "Thu", value: 4 }, { label: "Fri", value: 5 }, { label: "Sat", value: 6 }, { label: "Sun", value: 0 },
];

type ScheduleState = { days: number[]; time: string; timezone: string };

function StepSchedule({ onNext }: { onNext: () => void }) {
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);
  const [stateById, setStateById] = useState<Record<string, ScheduleState>>({});
  const [fetching, setFetching] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const browserTz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } })();
    fetch("/api/onboarding/accounts").then((r) => r.json()).then((d) => {
      const accs: ConnectedAccount[] = Array.isArray(d.accounts) ? d.accounts : [];
      setAccounts(accs);
      const init: Record<string, ScheduleState> = {};
      for (const a of accs) {
        const days = Array.from(new Set(a.schedules.map((s) => s.dayOfWeek)));
        const firstTime = a.schedules[0]?.scheduledTime;
        const time = firstTime && firstTime !== "23:59" ? firstTime : "";
        const tz = a.schedules[0]?.timezone || browserTz;
        init[a.id] = { days, time, timezone: tz };
      }
      setStateById(init);
    }).catch(console.error).finally(() => setFetching(false));
  }, []);

  const toggleDay = (id: string, day: number) =>
    setStateById((p) => {
      const cur = p[id];
      const days = cur.days.includes(day) ? cur.days.filter((d) => d !== day) : [...cur.days, day];
      return { ...p, [id]: { ...cur, days } };
    });
  const setTime = (id: string, time: string) => setStateById((p) => ({ ...p, [id]: { ...p[id], time } }));
  const setTimezone = (id: string, timezone: string) => setStateById((p) => ({ ...p, [id]: { ...p[id], timezone } }));

  const submit = async () => {
    for (const a of accounts) {
      const s = stateById[a.id];
      if (!s || s.days.length === 0) { toast.error("Please select at least one posting day"); return; }
      if (!s.timezone) { toast.error("Please select a timezone"); return; }
    }
    setSaving(true);
    try {
      const payload = accounts.map((a) => ({
        accountId: a.id,
        days: stateById[a.id].days,
        time: stateById[a.id].time || null,
        timezone: stateById[a.id].timezone,
      }));
      const res = await fetch("/api/onboarding/schedule", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accounts: payload }),
      });
      if (res.ok) onNext();
      else { const e = await res.json().catch(() => ({})); toast.error(e.error || "Failed to save schedule"); }
    } catch { toast.error("An error occurred"); } finally { setSaving(false); }
  };

  if (fetching) return <div className="flex justify-center items-center h-64"><Loader2 className="h-8 w-8 animate-spin text-sage-deep" /></div>;

  return (
    <div className="space-y-6">
      <H k="05 · Schedule" t="When do you post?" s="Pick the days you intend to post. We'll only check for missed posts on these days." />

      {accounts.length === 0 ? (
        <NoAccountsCard message="No accounts connected. You can configure your schedule in Settings after connecting an account." />
      ) : (
        accounts.map((acc) => {
          const s = stateById[acc.id];
          if (!s) return null;
          return (
            <div key={acc.id} className="rounded-2xl border border-border bg-cream-soft p-6 space-y-5">
              <AccountCardHeader acc={acc} />

              <div className="space-y-2">
                <Label>Posting days *</Label>
                <div className="flex flex-wrap gap-2">
                  {DAYS.map((d) => (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => toggleDay(acc.id, d.value)}
                      className={cn(
                        "h-10 w-12 rounded-xl text-xs font-medium border transition",
                        s.days.includes(d.value) ? "bg-sage-deep text-cream border-sage-deep" : "bg-white border-border hover:border-ink/30 text-ink/70"
                      )}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
                {s.days.length === 0 && <p className="text-xs text-destructive">Please select at least one posting day</p>}
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Preferred posting time (optional)</Label>
                  <Input type="time" value={s.time} onChange={(e) => setTime(acc.id, e.target.value)} className="bg-white" />
                  <p className="text-[11px] text-ink/50">We check if you&apos;ve posted after this time. Leave blank to check at end of day (11:59 PM).</p>
                </div>
                <div className="space-y-1.5">
                  <Label>Timezone *</Label>
                  <TimezoneCombobox value={s.timezone} onChange={(tz) => setTimezone(acc.id, tz)} />
                </div>
              </div>
            </div>
          );
        })
      )}

      <div className="pt-2 flex justify-end">
        <Button disabled={saving} onClick={submit} className="rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90 px-8">
          {saving ? "Saving..." : "Continue"}
        </Button>
      </div>
    </div>
  );
}

// ─── Step 6: Approval Mode ────────────────────────────────────────────────────
const APPROVAL_MODES = [
  { id: "AUTO_UPLOAD", icon: Zap, label: "Auto Post", desc: "When you miss a scheduled post, we generate and publish it immediately, then notify you via email.", best: "Users who trust AI output and want zero involvement", accent: "border-amber-400 bg-amber-50/60" },
  { id: "NOTIFY_AND_WAIT", icon: Bell, label: "Notify & Wait", desc: "We generate the post and email you a preview with Approve and Reject buttons. If you don't respond in time, it posts automatically.", best: "Users who want to stay in control but don't want to miss a day", accent: "border-sage-deep bg-sage/10", recommended: true },
  { id: "DRAFT_ONLY", icon: FileText, label: "Draft Only", desc: "We generate the post and save it as a draft. Nothing goes live until you publish it from the Posts page.", best: "Users who want full control over every post", accent: "border-ink/30 bg-ink/5" },
] as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type ApprovalState = { mode: string; email: string; waitHours: number };

function StepApproval({ onNext }: { onNext: () => void }) {
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);
  const [stateById, setStateById] = useState<Record<string, ApprovalState>>({});
  const [fetching, setFetching] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/onboarding/accounts").then((r) => r.json()).then((d) => {
      const accs: ConnectedAccount[] = Array.isArray(d.accounts) ? d.accounts : [];
      const userEmail: string = d.userEmail || "";
      setAccounts(accs);
      const init: Record<string, ApprovalState> = {};
      for (const a of accs) {
        const set = a.settings;
        init[a.id] = {
          mode: set?.approvalMode || "NOTIFY_AND_WAIT",
          email: set?.notificationEmail || userEmail,
          waitHours: set?.waitDurationMinutes ? Math.round(set.waitDurationMinutes / 60) : 2,
        };
      }
      setStateById(init);
    }).catch(console.error).finally(() => setFetching(false));
  }, []);

  const setMode = (id: string, mode: string) => setStateById((p) => ({ ...p, [id]: { ...p[id], mode } }));
  const setEmail = (id: string, email: string) => setStateById((p) => ({ ...p, [id]: { ...p[id], email } }));
  const setWait = (id: string, waitHours: number) => setStateById((p) => ({ ...p, [id]: { ...p[id], waitHours } }));

  const submit = async () => {
    for (const a of accounts) {
      const s = stateById[a.id];
      if (!s) continue;
      if (s.mode !== "DRAFT_ONLY" && !EMAIL_RE.test(s.email)) {
        toast.error("Please enter a valid notification email"); return;
      }
    }
    setSaving(true);
    try {
      const payload = accounts.map((a) => {
        const s = stateById[a.id];
        return {
          accountId: a.id,
          approvalMode: s.mode,
          waitDurationMinutes: s.mode === "NOTIFY_AND_WAIT" ? Math.min(720, Math.max(60, s.waitHours * 60)) : null,
          notificationEmail: s.mode === "DRAFT_ONLY" ? null : s.email,
        };
      });
      const res = await fetch("/api/onboarding/approval", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accounts: payload }),
      });
      if (res.ok) onNext();
      else { const e = await res.json().catch(() => ({})); toast.error(e.error || "Failed to save approval settings"); }
    } catch { toast.error("An error occurred"); } finally { setSaving(false); }
  };

  if (fetching) return <div className="flex justify-center items-center h-64"><Loader2 className="h-8 w-8 animate-spin text-sage-deep" /></div>;

  return (
    <div className="space-y-6">
      <H k="06 · Approval" t="How should the agent post?" s="Choose what happens when we generate a post for you. You can change this anytime in Settings." />

      {accounts.length === 0 ? (
        <NoAccountsCard message="Configure your approval preference when you connect an account from Settings." />
      ) : (
        accounts.map((acc) => {
          const s = stateById[acc.id];
          if (!s) return null;
          return (
            <div key={acc.id} className="rounded-2xl border border-border bg-cream-soft p-6 space-y-5">
              <AccountCardHeader acc={acc} />

              <div className="space-y-3">
                {APPROVAL_MODES.map((m) => {
                  const Icon = m.icon;
                  const selected = s.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMode(acc.id, m.id)}
                      className={cn(
                        "w-full text-left rounded-2xl border p-4 transition flex gap-4 bg-white",
                        selected ? m.accent : "border-border hover:border-ink/20"
                      )}
                    >
                      <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0", selected ? "bg-white shadow-sm" : "bg-ink/5")}>
                        <Icon className="h-5 w-5 text-ink/70" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-ink">{m.label}</span>
                          {"recommended" in m && m.recommended && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-sage-deep text-cream font-medium uppercase tracking-wide">Recommended</span>
                          )}
                          {selected && <Check className="h-4 w-4 text-sage-deep ml-auto" />}
                        </div>
                        <p className="text-sm text-ink/60 mt-1">{m.desc}</p>
                        <p className="text-[11px] text-ink/40 mt-1.5">Best for: {m.best}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {s.mode !== "DRAFT_ONLY" && (
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Notification email</Label>
                    <Input type="email" value={s.email} onChange={(e) => setEmail(acc.id, e.target.value)} placeholder="you@example.com" className="bg-white" />
                  </div>
                  {s.mode === "NOTIFY_AND_WAIT" && (
                    <div className="space-y-1.5">
                      <Label>Wait duration (hours)</Label>
                      <Input
                        type="number" min={1} max={12} value={s.waitHours}
                        onChange={(e) => setWait(acc.id, Math.min(12, Math.max(1, Number(e.target.value) || 1)))}
                        className="bg-white"
                      />
                      <p className="text-[11px] text-ink/50">After this time, we&apos;ll post automatically if you haven&apos;t responded.</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}

      <div className="pt-2 flex justify-end">
        <Button disabled={saving} onClick={submit} className="rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90 px-8">
          {saving ? "Finishing..." : <>Finish Setup <Sparkles className="ml-2 h-4 w-4" /></>}
        </Button>
      </div>
    </div>
  );
}