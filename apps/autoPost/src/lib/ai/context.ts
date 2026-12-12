import { db } from "@/lib/db";
import type {
  AccountBrandAnalysis,
  BrandProfile,
  ConnectedAccount,
  ContentPlanItem,
  GeneratedPost,
  Platform,
  PostEdit,
} from "@prisma/client";
import { formatInTimeZone } from "date-fns-tz";

/** Resolved field values after applying the override priority chain. */
export interface ResolvedBrandFields {
  brandName: string;
  niche: string;
  tone: string;
  description: string;
  aiSummary: string;
  visualStyle: string;
  primaryColor: string | null;
  secondaryColor: string | null;
  colorPalette: string[];
}

export interface PostBrief {
  topic: string;
  description: string | null;
  planItemId: string | null;
  suggestedCta: string | null;
  /** Pre-written caption from the plan item, used as a starting draft. */
  captionDraft: string | null;
}

export interface RecentPostSnippet {
  caption: string;
  hashtags: string[];
  wasEdited: boolean;
}

/** Everything the generation pipeline needs, loaded once from the DB. */
export interface GenerationContextData {
  account: ConnectedAccount;
  brandProfile: BrandProfile;
  analysis: AccountBrandAnalysis | null;
  resolved: ResolvedBrandFields;
  platform: Platform;
  brief: PostBrief | null;
  recentPosts: RecentPostSnippet[];
  dayOfWeek: string;
  scheduledFor: Date;
  timezone: string;
  /** Optional extra creative direction (AI Studio / manual generation). */
  instructions?: string;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string");
}

function extractColorPalette(
  analysis: AccountBrandAnalysis | null,
  profile: BrandProfile
): string[] {
  const fromPalette = asStringArray(analysis?.colorPalette);
  if (fromPalette.length > 0) return fromPalette;

  const fromBrandColors = analysis?.brandColors;
  if (Array.isArray(fromBrandColors)) {
    const hexes = fromBrandColors
      .map((c) => {
        if (typeof c === "object" && c !== null && "hex" in c) {
          return String((c as { hex: string }).hex);
        }
        return null;
      })
      .filter((h): h is string => Boolean(h));
    if (hexes.length > 0) return hexes;
  }

  const fallback: string[] = [];
  if (profile.primaryColor) fallback.push(profile.primaryColor);
  if (profile.secondaryColor) fallback.push(profile.secondaryColor);
  return fallback;
}

function resolveBrandFields(
  profile: BrandProfile,
  analysis: AccountBrandAnalysis | null
): ResolvedBrandFields {
  return {
    brandName: profile.brandName ?? "Your Brand",
    niche: profile.niche ?? "general",
    tone:
      analysis?.userOverrideTone ??
      analysis?.inferredTone ??
      profile.globalTone ??
      "professional",
    description: profile.brandDescription ?? "",
    aiSummary: profile.aiSummary ?? analysis?.analysisSummary ?? "",
    visualStyle:
      analysis?.userOverrideStyle ??
      analysis?.visualStyle ??
      profile.visualStyle ??
      "modern",
    primaryColor: profile.primaryColor,
    secondaryColor: profile.secondaryColor,
    colorPalette: extractColorPalette(analysis, profile),
  };
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

async function loadPlanBrief(
  accountId: string,
  scheduledFor: Date,
  planItemId?: string | null
): Promise<PostBrief | null> {
  const dateOnly = startOfUtcDay(scheduledFor);

  const item = planItemId
    ? await db.contentPlanItem.findFirst({
        where: {
          id: planItemId,
          plan: { accountId },
        },
      })
    : await db.contentPlanItem.findFirst({
        where: {
          scheduledDate: dateOnly,
          status: "PENDING",
          plan: { accountId },
        },
        orderBy: { createdAt: "asc" },
      });

  if (!item?.topic) return null;

  return {
    topic: item.topic,
    description: item.description ?? item.goal ?? null,
    planItemId: item.id,
    suggestedCta: item.suggestedCTA ?? null,
    captionDraft: item.caption ?? null,
  };
}

async function loadRecentPosts(accountId: string): Promise<RecentPostSnippet[]> {
  const posts = await db.generatedPost.findMany({
    where: {
      accountId,
      status: "UPLOADED",
      caption: { not: null },
    },
    orderBy: { publishedAt: "desc" },
    take: 10,
    include: {
      edits: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });

  return posts.map((post) => snippetFromPost(post));
}

function snippetFromPost(
  post: GeneratedPost & { edits: PostEdit[] }
): RecentPostSnippet {
  const edited = post.edits[0];
  const caption = edited?.editedCaption ?? post.caption ?? "";
  const hashtags = asStringArray(edited?.editedHashtags ?? post.hashtags);
  return {
    caption,
    hashtags,
    wasEdited: Boolean(edited),
  };
}

async function resolveTimezone(accountId: string): Promise<string> {
  const schedule = await db.accountSchedule.findFirst({
    where: { accountId, isActive: true },
    select: { timezone: true },
  });
  return schedule?.timezone ?? "UTC";
}

export interface LoadContextInput {
  userId: string;
  accountId: string;
  scheduledFor?: Date;
  planItemId?: string | null;
  timezone?: string;
  instructions?: string;
}

/**
 * Load brand profile, account analysis, optional content-plan brief, and recent
 * post history for a connected account. Applies the override priority chain
 * (Feature 6.1 / 6.4).
 */
export async function loadGenerationContext(
  input: LoadContextInput
): Promise<GenerationContextData> {
  const scheduledFor = input.scheduledFor ?? new Date();

  const account = await db.connectedAccount.findFirst({
    where: { id: input.accountId, userId: input.userId },
    include: { brandAnalysis: true },
  });

  if (!account) {
    throw new Error("Connected account not found or does not belong to this user.");
  }

  const brandProfile = await db.brandProfile.findUnique({
    where: { userId: input.userId },
  });

  if (!brandProfile) {
    throw new Error("Brand profile not found. Complete onboarding first.");
  }

  const timezone =
    input.timezone ?? (await resolveTimezone(account.id));

  const [brief, recentPosts] = await Promise.all([
    loadPlanBrief(account.id, scheduledFor, input.planItemId),
    loadRecentPosts(account.id),
  ]);

  const dayOfWeek = formatInTimeZone(scheduledFor, timezone, "EEEE");

  return {
    account,
    brandProfile,
    analysis: account.brandAnalysis,
    resolved: resolveBrandFields(brandProfile, account.brandAnalysis),
    platform: account.platform,
    brief,
    recentPosts,
    dayOfWeek,
    scheduledFor,
    timezone,
    instructions: input.instructions,
  };
}

/** Serialize resolved context into a block injected into GPT system prompts. */
export function buildContextBlock(ctx: GenerationContextData): string {
  const { resolved: r, analysis: a, recentPosts } = ctx;
  const pillars = asStringArray(a?.contentPillars ?? ctx.brandProfile.contentStyles);
  const hashtags = asStringArray(a?.commonHashtags);

  const lines = [
    `Brand: ${r.brandName}`,
    `Niche: ${r.niche}`,
    `Tone: ${r.tone}`,
    `Visual style: ${r.visualStyle}`,
    r.description ? `Description: ${r.description}` : null,
    r.aiSummary ? `Brand summary: ${r.aiSummary}` : null,
    a?.analysisSummary ? `Voice summary: ${a.analysisSummary}` : null,
    a?.captionStyle ? `Caption style: ${a.captionStyle}` : null,
    a?.averageCaptionLength
      ? `Target caption length: ~${a.averageCaptionLength} words`
      : null,
    a?.averageHashtagCount
      ? `Target hashtag count: ~${a.averageHashtagCount}`
      : null,
    hashtags.length ? `Common hashtags: ${hashtags.join(", ")}` : null,
    a?.ctaStyle ? `CTA pattern: ${a.ctaStyle}` : null,
    pillars.length ? `Content pillars: ${pillars.join(", ")}` : null,
    r.colorPalette.length ? `Color palette: ${r.colorPalette.join(", ")}` : null,
  ].filter(Boolean);

  if (recentPosts.length > 0) {
    lines.push("", "Recent published posts (style reference only):");
    for (const p of recentPosts.slice(0, 5)) {
      const tags = p.hashtags.length ? ` #${p.hashtags.join(" #")}` : "";
      lines.push(`- ${p.caption.slice(0, 200)}${tags}${p.wasEdited ? " [user-edited]" : ""}`);
    }
  }

  return lines.join("\n");
}
