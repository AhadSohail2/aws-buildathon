export type PostStatus =
  | "draft"
  | "generated"
  | "pending"
  | "approved"
  | "rejected"
  | "uploaded"
  | "failed";

export type Platform = "instagram";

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
  { platform: "instagram", connected: true, handle: "@lumen.studio", followers: 12400 },
];

export const posts: Post[] = [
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
];

export const planItems: PlanItem[] = [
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
  { id: "a1", type: "generated", text: "AI drafted an Instagram post — pending your approval", time: "12m ago" },
  { id: "a2", type: "uploaded", text: "Posted to Instagram · Color study #214", time: "2h ago" },
  { id: "a3", type: "detected", text: "Missed scheduled Instagram post detected · 11:00", time: "yesterday" },
  { id: "a4", type: "brand", text: "Brand profile updated — tone refined", time: "2d ago" },
  { id: "a5", type: "approved", text: "You approved 3 posts in the queue", time: "3d ago" },
];

export const notifications = [
  { id: "n1", group: "Today", type: "approval", title: "Approval needed", body: "AI drafted an Instagram post for tomorrow 9:00am.", time: "12m" },
  { id: "n2", group: "Today", type: "success", title: "Posted to Instagram", body: "Color study #214 went live.", time: "2h" },
  { id: "n3", group: "Earlier", type: "warning", title: "Missed post detected", body: "Yesterday's 11:00 Instagram post was skipped.", time: "1d" },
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