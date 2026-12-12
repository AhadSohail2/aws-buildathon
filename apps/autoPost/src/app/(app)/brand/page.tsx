"use client";
import { FaInstagram, FaLinkedin } from "react-icons/fa";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, Loader2, Plus, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type BrandColor = { hex: string; role: string; source: string };

type Account = {
  id: string;
  username: string | null;
  displayName: string | null;
  profileImage: string | null;
};

interface ProfileState {
  brandName: string;
  niche: string;
  globalTone: string;
  brandDescription: string;
  visualStyle: string;
  aiSummary: string;
}

interface InstagramIntel {
  audienceType: string;
  postingFrequency: string;
  captionStyle: string;
  ctaStyle: string;
  contentPillars: string[];
  commonHashtags: string[];
}

const EMPTY_PROFILE: ProfileState = {
  brandName: "",
  niche: "",
  globalTone: "",
  brandDescription: "",
  visualStyle: "",
  aiSummary: "",
};

const EMPTY_INTEL: InstagramIntel = {
  audienceType: "",
  postingFrequency: "",
  captionStyle: "",
  ctaStyle: "",
  contentPillars: [],
  commonHashtags: [],
};

export default function Brand() {
  const [tab, setTab] = useState<"linkedin" | "instagram">("instagram");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [account, setAccount] = useState<Account | null>(null);
  const [profile, setProfile] = useState<ProfileState>(EMPTY_PROFILE);
  const [intel, setIntel] = useState<InstagramIntel>(EMPTY_INTEL);
  const [brandColors, setBrandColors] = useState<BrandColor[]>([]);

  useEffect(() => {
    fetch("/api/user/brand-profile")
      .then((r) => r.json())
      .then((d) => {
        const p = d.profile || {};
        const a = d.analysis || {};
        setAccount(d.account || null);
        setProfile({
          brandName: p.brandName || "",
          niche: p.niche || "",
          globalTone: p.globalTone || a.inferredTone || "",
          brandDescription: p.brandDescription || "",
          visualStyle: p.visualStyle || a.visualStyle || "",
          aiSummary: p.aiSummary || a.analysisSummary || "",
        });
        setIntel({
          audienceType: a.audienceType || "",
          postingFrequency: a.postingFrequency || "",
          captionStyle: a.captionStyle || "",
          ctaStyle: a.ctaStyle || "",
          contentPillars: Array.isArray(a.contentPillars)
            ? a.contentPillars
            : Array.isArray(p.contentStyles)
            ? p.contentStyles
            : [],
          commonHashtags: Array.isArray(a.commonHashtags) ? a.commonHashtags : [],
        });
        setBrandColors(Array.isArray(a.brandColors) ? a.brandColors : []);
      })
      .catch(() => toast.error("Failed to load brand profile"))
      .finally(() => setLoading(false));
  }, []);

  const updateProfile = (k: keyof ProfileState, v: string) =>
    setProfile((p) => ({ ...p, [k]: v }));
  const updateIntel = (k: keyof InstagramIntel, v: string) =>
    setIntel((p) => ({ ...p, [k]: v }));

  const updateColor = (i: number, hex: string) =>
    setBrandColors((p) => p.map((c, idx) => (idx === i ? { ...c, hex } : c)));
  const removeColor = (i: number) =>
    setBrandColors((p) => p.filter((_, idx) => idx !== i));
  const addColor = () =>
    setBrandColors((p) => [
      ...p,
      { hex: "#1f2a24", role: p.length === 0 ? "primary" : "accent", source: "manually added" },
    ]);

  const addPillar = () =>
    setIntel((p) => ({ ...p, contentPillars: [...p.contentPillars, "New pillar"] }));
  const updatePillar = (i: number, v: string) =>
    setIntel((p) => ({
      ...p,
      contentPillars: p.contentPillars.map((c, idx) => (idx === i ? v : c)),
    }));
  const removePillar = (i: number) =>
    setIntel((p) => ({
      ...p,
      contentPillars: p.contentPillars.filter((_, idx) => idx !== i),
    }));

  const removeHashtag = (i: number) =>
    setIntel((p) => ({
      ...p,
      commonHashtags: p.commonHashtags.filter((_, idx) => idx !== i),
    }));

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/user/brand-profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandName: profile.brandName,
          niche: profile.niche,
          globalTone: profile.globalTone,
          brandDescription: profile.brandDescription,
          visualStyle: profile.visualStyle,
          aiSummary: profile.aiSummary,
          brandColors,
          audienceType: intel.audienceType,
          postingFrequency: intel.postingFrequency,
          captionStyle: intel.captionStyle,
          ctaStyle: intel.ctaStyle,
          contentPillars: intel.contentPillars,
          commonHashtags: intel.commonHashtags,
        }),
      });
      if (!res.ok) throw new Error();
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    } catch {
      toast.error("Failed to save changes");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-sage-deep" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-sage-deep via-sage-deep to-[#1a261e] text-cream p-8 lg:p-10">
        <div className="absolute -bottom-24 -right-16 h-80 w-80 rounded-full halo opacity-40 mix-blend-soft-light" />
        <div className="absolute -top-24 -left-10 h-64 w-64 rounded-full bg-glow/10 blur-3xl" />
        <div className="relative flex items-end justify-between gap-6 flex-wrap">
          <div className="min-w-0">
            <div className="text-glow/90 text-xs uppercase tracking-[0.3em] flex items-center gap-2"><Sparkles className="h-3 w-3" /> Brand intelligence</div>
            <h1 className="mt-3 font-display text-5xl lg:text-6xl leading-[1.03]">What we know<br/><span className="italic text-cream/75">about {profile.brandName || "your brand"}.</span></h1>
            <p className="mt-4 text-cream/65 max-w-xl text-[15px] leading-relaxed">Click any field to edit. The AI uses this as the single source of truth for every draft it writes.</p>
            {brandColors.length > 0 && (
              <div className="mt-6 flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-wider text-cream/40">Palette</span>
                <div className="flex items-center -space-x-1.5">
                  {brandColors.slice(0, 6).map((c, i) => (
                    <span key={i} className="h-6 w-6 rounded-full ring-2 ring-sage-deep shadow-sm" style={{ backgroundColor: c.hex }} title={`${c.role} · ${c.hex}`} />
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="flex items-center gap-3">
            {saved && (
              <motion.span initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className="text-xs text-glow inline-flex items-center gap-1"><Check className="h-3 w-3" /> Saved</motion.span>
            )}
            <Button onClick={save} disabled={saving} className="rounded-full bg-cream text-sage-deep hover:bg-cream/90 shadow-lg shadow-black/10">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save all
            </Button>
          </div>
        </div>
      </motion.div>

      <div className="grid lg:grid-cols-[1fr_1.25fr] gap-5 items-start">
        <div className="glass rounded-[1.75rem] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-display text-2xl">Global profile</div>
              <div className="text-xs text-ink/50">Applies to every platform</div>
            </div>
            <span className="text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full bg-sage/15 text-sage-deep inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-sage-deep animate-pulse" /> Live</span>
          </div>
          <div className="space-y-1.5">
            <EditField k="Brand name" v={profile.brandName} onChange={(v) => updateProfile("brandName", v)} />
            <EditField k="Niche" v={profile.niche} onChange={(v) => updateProfile("niche", v)} />
            <EditField k="Tone" v={profile.globalTone} onChange={(v) => updateProfile("globalTone", v)} />
            <EditField k="Description" v={profile.brandDescription} onChange={(v) => updateProfile("brandDescription", v)} multi />
            <EditField k="Visual style" v={profile.visualStyle} onChange={(v) => updateProfile("visualStyle", v)} multi />
          </div>

          <div className="rounded-2xl bg-cream-soft/70 border border-sage/15 p-4">
            <div className="text-[10px] uppercase tracking-wider text-ink/50">Brand colors</div>
            <div className="mt-3 space-y-2">
              {brandColors.length === 0 && (
                <div className="text-xs text-ink/40">No colors yet — add your brand colors below.</div>
              )}
              {brandColors.map((c, i) => (
                <div key={i} className="group flex items-center gap-2.5 rounded-xl bg-background/60 p-1.5 pr-2 transition hover:bg-background">
                  <label className="relative h-9 w-9 rounded-lg overflow-hidden border border-border flex-shrink-0 cursor-pointer shadow-inner" style={{ backgroundColor: c.hex }}>
                    <input
                      type="color"
                      value={c.hex}
                      onChange={(e) => updateColor(i, e.target.value)}
                      className="absolute inset-0 opacity-0 cursor-pointer"
                    />
                  </label>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-ink capitalize leading-tight">{c.role}</div>
                    <Input
                      value={c.hex}
                      onChange={(e) => updateColor(i, e.target.value)}
                      className="font-mono uppercase border-0 bg-transparent shadow-none focus-visible:ring-0 px-0 h-5 text-[11px] text-ink/50"
                    />
                  </div>
                  <button onClick={() => removeColor(i)} className="opacity-0 group-hover:opacity-100 text-ink/40 hover:text-destructive transition p-1"><X className="h-4 w-4" /></button>
                </div>
              ))}
              <button onClick={addColor} className="mt-1 text-xs px-3 py-1.5 rounded-full border border-dashed border-sage/40 text-sage-deep hover:bg-sage/5 inline-flex items-center gap-1 transition"><Plus className="h-3 w-3" /> Add color</button>
            </div>
          </div>
        </div>

        <div className="glass rounded-[1.75rem] p-6">
          <div className="flex items-center justify-between mb-5">
            <div className="font-display text-2xl">Per-platform voice</div>
            <div className="flex items-center gap-1 bg-cream-soft rounded-full p-1">
              <TabBtn active={tab === "instagram"} onClick={() => setTab("instagram")} icon={<FaInstagram className="h-3.5 w-3.5" />}>Instagram</TabBtn>
              <TabBtn active={tab === "linkedin"} onClick={() => setTab("linkedin")} icon={<FaLinkedin className="h-3.5 w-3.5" />}>LinkedIn</TabBtn>
            </div>
          </div>

          {tab === "linkedin" ? (
            <motion.div key="linkedin" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center justify-center text-center py-20 px-6">
              <div className="h-14 w-14 rounded-2xl bg-[#0a66c2]/10 grid place-items-center text-[#0a66c2] mb-4">
                <FaLinkedin className="h-7 w-7" />
              </div>
              <div className="font-display text-xl">LinkedIn is coming soon</div>
              <p className="mt-2 text-sm text-ink/50 max-w-sm">Per-platform voice for LinkedIn isn&apos;t available yet. For now, your brand intelligence is tuned for Instagram.</p>
              <span className="mt-4 text-[10px] uppercase tracking-wider px-3 py-1 rounded-full bg-ink/5 text-ink/50">Not connected</span>
            </motion.div>
          ) : (
            <motion.div key="instagram" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
              {account && (
                <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-cream-soft to-cream-soft/40 border border-sage/10 p-3">
                  <div className="h-10 w-10 rounded-full overflow-hidden bg-gradient-to-br from-pink-500 to-orange-400 grid place-items-center text-white flex-shrink-0 ring-2 ring-background">
                    {account.profileImage ? <img src={account.profileImage} alt="" className="h-full w-full object-cover" /> : <FaInstagram className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-ink truncate">@{account.username || "your account"}</div>
                    <div className="text-[11px] text-ink/50">Instagram Business</div>
                  </div>
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-3">
                <EditBlock k="Audience" v={intel.audienceType} onChange={(v) => updateIntel("audienceType", v)} multi />
                <EditBlock k="Posting pattern" v={intel.postingFrequency} onChange={(v) => updateIntel("postingFrequency", v)} />
                <EditBlock k="Caption style" v={intel.captionStyle} onChange={(v) => updateIntel("captionStyle", v)} multi />
                <EditBlock k="CTA style" v={intel.ctaStyle} onChange={(v) => updateIntel("ctaStyle", v)} multi />
              </div>

              <div className="rounded-2xl bg-cream-soft p-4 border border-sage/15">
                <div className="text-[11px] uppercase tracking-wider text-ink/50">Content pillars</div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {intel.contentPillars.map((c, i) => (
                    <span key={i} className="group inline-flex items-center gap-1 text-xs pl-2.5 pr-1.5 py-1 rounded-full bg-background border border-border transition hover:border-sage/40">
                      <input
                        value={c}
                        onChange={(e) => updatePillar(i, e.target.value)}
                        className="bg-transparent outline-none w-auto"
                        size={Math.max(c.length, 4)}
                      />
                      <button onClick={() => removePillar(i)} className="text-ink/40 hover:text-destructive transition"><X className="h-3 w-3" /></button>
                    </span>
                  ))}
                  <button onClick={addPillar} className="text-xs px-2.5 py-1 rounded-full border border-dashed border-sage/40 text-sage-deep hover:bg-sage/5 inline-flex items-center gap-1 transition"><Plus className="h-3 w-3" /> Add pillar</button>
                </div>
              </div>

              {intel.commonHashtags.length > 0 && (
                <div className="rounded-2xl bg-cream-soft p-4 border border-sage/15">
                  <div className="text-[11px] uppercase tracking-wider text-ink/50">Common hashtags</div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {intel.commonHashtags.map((h, i) => (
                      <span key={i} className="group inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-background border border-border text-ink/70">
                        #{h.replace(/^#/, "")}
                        <button onClick={() => removeHashtag(i)} className="opacity-0 group-hover:opacity-100 text-ink/40 hover:text-destructive transition"><X className="h-3 w-3" /></button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </div>
      </div>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-sage-deep via-sage-deep to-[#1a261e] text-cream p-8 lg:p-10">
        <div className="absolute -top-16 -right-12 h-64 w-64 rounded-full halo opacity-40 mix-blend-soft-light" />
        <div className="absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-glow/10 blur-3xl" />
        <div className="relative grid lg:grid-cols-[16rem_1fr] gap-8 items-start">
          <div>
            <div className="text-glow/90 text-xs uppercase tracking-[0.3em] flex items-center gap-2"><Sparkles className="h-3 w-3" /> AI summary</div>
            <h3 className="mt-3 font-display text-3xl lg:text-4xl leading-[1.05]">How the AI<br/><span className="italic text-cream/75">reads your brand.</span></h3>
            <p className="mt-3 text-cream/55 text-sm leading-relaxed max-w-xs">A living description that shapes every caption, hook, and call-to-action it writes for you.</p>
          </div>
          <div className="relative">
            <span aria-hidden className="absolute -top-8 -left-3 font-display text-8xl leading-none text-cream/10 select-none">&ldquo;</span>
            <Textarea
              value={profile.aiSummary}
              onChange={(e) => updateProfile("aiSummary", e.target.value)}
              placeholder="Describe your brand voice for sharper AI output…"
              rows={5}
              className="relative border-0 bg-transparent shadow-none focus-visible:ring-0 px-0 resize-none text-lg lg:text-xl text-cream/90 italic font-display leading-relaxed placeholder:text-cream/35"
            />
          </div>
        </div>
      </motion.div>
    </div>
  );
}

function EditField({ k, v, onChange, multi }: { k: string; v: string; onChange: (v: string) => void; multi?: boolean }) {
  const [focused, setFocused] = useState(false);
  return (
    <div className={cn("rounded-xl px-3 py-2 transition border", focused ? "border-sage bg-cream-soft" : "border-transparent hover:bg-cream-soft/60")}>
      <div className="text-[10px] uppercase tracking-wider text-ink/50">{k}</div>
      {multi ? (
        <Textarea
          value={v}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="mt-0.5 border-0 bg-transparent shadow-none focus-visible:ring-0 px-0 min-h-0 resize-none text-sm leading-relaxed"
          rows={3}
        />
      ) : (
        <Input
          value={v}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="mt-0.5 border-0 bg-transparent shadow-none focus-visible:ring-0 px-0 h-7 text-sm"
        />
      )}
    </div>
  );
}

function TabBtn({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={cn("flex items-center gap-2 px-3.5 h-8 rounded-full text-xs transition", active ? "bg-sage-deep text-cream shadow" : "text-ink/70 hover:text-ink")}>
      {icon}{children}
    </button>
  );
}

function EditBlock({ k, v, onChange, multi }: { k: string; v: string; onChange: (v: string) => void; multi?: boolean }) {
  const [focused, setFocused] = useState(false);
  return (
    <div className={cn("rounded-2xl p-4 border transition flex flex-col min-h-[104px]", focused ? "bg-background border-sage shadow-sm" : "bg-cream-soft border-sage/10 hover:border-sage/25")}>
      <div className="text-[11px] uppercase tracking-wider text-ink/50">{k}</div>
      {multi ? (
        <Textarea
          value={v}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="mt-1 border-0 bg-transparent shadow-none focus-visible:ring-0 px-0 min-h-0 resize-none text-sm leading-relaxed flex-1"
          rows={2}
        />
      ) : (
        <Input
          value={v}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="mt-1 border-0 bg-transparent shadow-none focus-visible:ring-0 px-0 h-7 text-sm"
        />
      )}
    </div>
  );
}
