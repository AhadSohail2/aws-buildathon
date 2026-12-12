export type PostStatus =
  | "draft"
  | "generated"
  | "pending"
  | "approved"
  | "rejected"
  | "uploaded"
  | "failed";

export type Platform = "linkedin" | "instagram";

export interface Post {
  id: string;
  caption: string;
  hashtags: string[];
  cta: string;
  platform: Platform;
  status: PostStatus;
  source: "ai" | "manual";
  createdAt: string;
  scheduledFor?: string;
  image?: string;
  prompt?: string;
  model?: string;
}

export interface PlanItem {
  id: string;
  topic: string;
  goal: string;
  description: string;
  cta: string;
  platform: Platform;
  date: string;
  status: "planned" | "in-progress" | "completed";
}

export interface Account {
  platform: Platform;
  connected: boolean;
  handle?: string;
  followers?: number;
}

export const brand = {
  name: "Lumen Studio",
  niche: "Independent design studio · brand & web",
  tone: "Confident, warm, considered",
  description:
    "We craft identity systems and digital products for ambitious founders. Less noise, more meaning.",
  visualStyle: "Editorial, muted sage, generous whitespace, serif headlines",
  summary:
    "Lumen Studio is a small, opinionated design practice. Posts should feel like a quiet conversation, not a megaphone — share process, share thinking, share craft.",
};

export const platformIntel = {
  linkedin: {
    audience: "Founders, product leaders, fellow designers",
    pillars: ["Process behind the work", "Founder lessons", "Studio culture", "Design opinions"],
    posting: "Tue / Thu mornings, 9:00am local",
    caption: "Long-form, narrative, 3–5 short paragraphs",
    hashtags: "Minimal — 2 to 3, lowercase",
    cta: "Soft — 'curious to hear yours', 'reply if this resonates'",
  },
  instagram: {
    audience: "Creative directors, brand builders, design-curious founders",
    pillars: ["Behind-the-scenes", "Mood references", "Type & color studies", "Client reveals"],
    posting: "Mon / Wed / Fri, 11:00am local",
    caption: "Tight — one sentence hook, a beat, a thought",
    hashtags: "5–8 niche tags, lowercase, no spammy bundles",
    cta: "Visual — 'save for later', 'tap if you'd brief this'",
  },
};

export const accounts: Account[] = [
  { platform: "linkedin", connected: true, handle: "lumen-studio", followers: 4820 },
  { platform: "instagram", connected: true, handle: "@lumen.studio", followers: 12400 },
];

export const posts: Post[] = [
  {
    id: "p1",
    caption:
      "We almost didn't ship this one. The first three rounds felt right but read flat — it took a fourth pass to find the warmth that made the system feel inevitable.",
    hashtags: ["#brandidentity", "#designprocess"],
    cta: "What's a project you almost killed?",
    platform: "linkedin",
    status: "pending",
    source: "ai",
    createdAt: "2026-06-18T08:12:00Z",
    scheduledFor: "2026-06-19T09:00:00Z",
    prompt: "Reflection on iteration in a recent brand project",
    model: "Lumen v3",
    image: "creator-mustard",
  },
  {
    id: "p2",
    caption: "Quiet morning. Type studies for a wellness brand we'll show soon.",
    hashtags: ["#typography", "#brandinprogress", "#studiolife"],
    cta: "Save for later",
    platform: "instagram",
    status: "approved",
    source: "ai",
    createdAt: "2026-06-17T11:00:00Z",
    scheduledFor: "2026-06-18T11:00:00Z",
    model: "Lumen v3",
    image: "studio-result",
  },
  {
    id: "p3",
    caption:
      "A short note on naming: the brief said 'modern, premium, trustworthy' — three words that mean nothing. Here's how we got to one that did.",
    hashtags: ["#naming", "#brandstrategy"],
    cta: "How do you cut through vague briefs?",
    platform: "linkedin",
    status: "uploaded",
    source: "manual",
    createdAt: "2026-06-15T09:02:00Z",
    image: "creator-chair",
  },
  {
    id: "p4",
    caption: "Color study #214. We keep coming back to this sage.",
    hashtags: ["#colorstudy", "#palette", "#designdetails"],
    cta: "Tap if you'd brief this",
    platform: "instagram",
    status: "generated",
    source: "ai",
    createdAt: "2026-06-18T07:30:00Z",
    model: "Lumen v3",
    prompt: "Color study post, sage palette",
    image: "hero-bg",
  },
  {
    id: "p5",
    caption: "Draft — three openings, none of them right yet.",
    hashtags: [],
    cta: "",
    platform: "linkedin",
    status: "draft",
    source: "manual",
    createdAt: "2026-06-18T06:00:00Z",
  },
  {
    id: "p6",
    caption: "Failed to publish — Instagram token expired.",
    hashtags: ["#process"],
    cta: "",
    platform: "instagram",
    status: "failed",
    source: "ai",
    createdAt: "2026-06-14T11:00:00Z",
    model: "Lumen v2",
    image: "auth-bg",
  },
  {
    id: "p7",
    caption:
      "Rejected this one — it was too clever and not honest enough. The AI suggested a punchline; we wanted a reflection.",
    hashtags: ["#writing"],
    cta: "",
    platform: "linkedin",
    status: "rejected",
    source: "ai",
    createdAt: "2026-06-13T08:00:00Z",
    model: "Lumen v3",
    prompt: "Witty post about late nights",
    image: "creator-smile",
  },
];

export const planItems: PlanItem[] = [
  {
    id: "pl1",
    topic: "How we name brands",
    goal: "Authority",
    description: "A 4-step framework with one real example from this quarter.",
    cta: "Reply with the worst brief you've ever received",
    platform: "linkedin",
    date: "2026-06-15",
    status: "planned",
  },
  {
    id: "pl2",
    topic: "Sage palette reveal",
    goal: "Engagement",
    description: "Carousel — five frames building the palette from one anchor color.",
    cta: "Save for later",
    platform: "instagram",
    date: "2026-06-16",
    status: "in-progress",
  },
  {
    id: "pl3",
    topic: "Studio diary: June",
    goal: "Connection",
    description: "What we shipped, what we killed, what we learned.",
    cta: "What did your month look like?",
    platform: "linkedin",
    date: "2026-06-18",
    status: "planned",
  },
  {
    id: "pl4",
    topic: "Type pairing study",
    goal: "Education",
    description: "Instrument Serif × Inter Tight — why it works.",
    cta: "Tap if you'd use this combo",
    platform: "instagram",
    date: "2026-06-19",
    status: "completed",
  },
  {
    id: "pl5",
    topic: "Behind a logomark",
    goal: "Process",
    description: "Five iterations and the constraint that unlocked the final mark.",
    cta: "Which version would you pick?",
    platform: "instagram",
    date: "2026-06-17",
    status: "planned",
  },
  {
    id: "pl6",
    topic: "Quiet briefs win",
    goal: "Authority",
    description: "Why the best clients write short, specific briefs.",
    cta: "Your worst brief?",
    platform: "linkedin",
    date: "2026-06-20",
    status: "planned",
  },
  {
    id: "pl7",
    topic: "Saturday studio reset",
    goal: "Connection",
    description: "Carousel from the morning reset routine.",
    cta: "Save it",
    platform: "instagram",
    date: "2026-06-21",
    status: "planned",
  },
];

export const activity = [
  { id: "a1", type: "generated", text: "AI drafted a post for LinkedIn — pending your approval", time: "12m ago" },
  { id: "a2", type: "uploaded", text: "Posted to Instagram · Color study #214", time: "2h ago" },
  { id: "a3", type: "detected", text: "Missed scheduled post detected · 11:00 LinkedIn", time: "yesterday" },
  { id: "a4", type: "brand", text: "Brand profile updated — tone refined", time: "2d ago" },
  { id: "a5", type: "approved", text: "You approved 3 posts in the queue", time: "3d ago" },
];

export const notifications = [
  { id: "n1", group: "Today", type: "approval", title: "Approval needed", body: "AI drafted a LinkedIn post for tomorrow 9:00am.", time: "12m" },
  { id: "n2", group: "Today", type: "success", title: "Posted to Instagram", body: "Color study #214 went live.", time: "2h" },
  { id: "n3", group: "Earlier", type: "warning", title: "Missed post detected", body: "Yesterday's 11:00 LinkedIn post was skipped.", time: "1d" },
  { id: "n4", group: "Earlier", type: "error", title: "Upload failed", body: "Instagram token expired — reconnect to resume.", time: "4d" },
];

export const statusLabel: Record<PostStatus, string> = {
  draft: "Draft",
  generated: "Generated",
  pending: "Pending approval",
  approved: "Approved",
  rejected: "Rejected",
  uploaded: "Uploaded",
  failed: "Failed",
};

export const statusTone: Record<PostStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  generated: "bg-accent text-accent-foreground",
  pending: "bg-[color-mix(in_oklab,var(--glow)_60%,transparent)] text-ink",
  approved: "bg-sage/15 text-sage-deep",
  rejected: "bg-destructive/15 text-destructive",
  uploaded: "bg-sage-deep text-cream",
  failed: "bg-destructive/20 text-destructive",
};