import { db } from "@/lib/db";
import { decrypt } from "@/lib/encryption";
import {
  fetchInstagramImagePosts,
  NoImagePostsError,
  NoPostsError,
} from "@/lib/instagram/fetch-media";
import { buildFeedImages, uploadFeedGrid } from "@/lib/instagram/build-grid";
import {
  BRAND_VISION_SYSTEM_PROMPT,
  buildCaptionContext,
  normalizeBrandVisionResult,
} from "@/lib/openai/brand-vision-prompt";
import type { BrandVisionResult } from "@/lib/instagram/types";
import { Prisma } from "@prisma/client";
import type OpenAI from "openai";
import { aiProviderName, getChatClient, textModel } from "@/lib/ai/config";

/** OpenAI-only image "detail" hint; omitted for Gemini. */
const detailHint = (level: "high" | "low") =>
  aiProviderName() === "openai" ? { detail: level } : {};

interface CaptionAnalysis {
  inferredTone?: string;
  audienceType?: string;
  captionStyle?: string;
  averageCaptionLength?: number;
  averageHashtagCount?: number;
  contentPillars?: string[];
  commonHashtags?: string[];
  ctaStyle?: string;
  postingFrequency?: string;
  analysisSummary?: string;
}

/**
 * Analyze caption text for tone, audience, content pillars, hashtags, etc.
 */
async function analyzeCaptions(
  openai: OpenAI,
  captions: string[]
): Promise<CaptionAnalysis> {
  if (captions.length === 0) return {};

  const combined = captions.join("\n\n---\n\n");

  const res = await openai.chat.completions.create({
    model: textModel(),
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: `You are a brand identity analyst specializing in Instagram content strategy.
Analyze the provided Instagram post captions to identify the brand's voice and style.
Return a JSON object with:
- inferredTone: string (e.g. "Educational & Conversational", "Inspirational", "Professional")
- audienceType: string (e.g. "Tech entrepreneurs", "Fitness enthusiasts")
- captionStyle: string (e.g. "Short punchy", "Long-form storytelling", "Bullet-point lists")
- averageCaptionLength: number (estimated avg word count)
- averageHashtagCount: number (estimated avg hashtags per post)
- contentPillars: string[] (3-5 recurring content themes)
- commonHashtags: string[] (top recurring hashtags without #)
- ctaStyle: string (e.g. "Question-based", "Link in bio", "Comment below")
- postingFrequency: string (estimated, e.g. "Daily", "3x/week")
- analysisSummary: string (2-3 sentence brand voice summary for AI content generation)`,
      },
      {
        role: "user",
        content: `Here are ${captions.length} recent Instagram captions:\n\n${combined}`,
      },
    ],
  });

  try {
    return JSON.parse(res.choices[0].message.content || "{}");
  } catch {
    return {};
  }
}

/**
 * Run GPT-4o Vision on the composed feed grid + detail crops to extract
 * intentional brand colors and visual style.
 */
async function analyzeVisuals(
  openai: OpenAI,
  gridDataUrl: string | null,
  detailDataUrls: string[],
  captions: string[]
): Promise<BrandVisionResult> {
  const content: OpenAI.Chat.ChatCompletionContentPart[] = [
    {
      type: "text",
      text: "Analyze this brand's Instagram feed for intentional visual brand identity, following your rules strictly.",
    },
  ];

  if (gridDataUrl) {
    content.push({
      type: "image_url",
      image_url: { url: gridDataUrl, ...detailHint("high") },
    });
  }

  for (const detail of detailDataUrls) {
    content.push({
      type: "image_url",
      image_url: { url: detail, ...detailHint("low") },
    });
  }

  content.push({ type: "text", text: buildCaptionContext(captions) });

  const res = await openai.chat.completions.create({
    model: textModel(),
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: BRAND_VISION_SYSTEM_PROMPT },
      { role: "user", content },
    ],
  });

  let parsed: unknown = {};
  try {
    parsed = JSON.parse(res.choices[0].message.content || "{}");
  } catch {
    parsed = {};
  }

  return normalizeBrandVisionResult(parsed);
}

export interface AnalyzeAccountOptions {
  /**
   * When true (onboarding's first analysis), also writes inferred values into
   * the global `BrandProfile` and advances onboarding to the Review step.
   * Refresh runs leave the BrandProfile (and any user edits) untouched.
   */
  advanceOnboarding?: boolean;
}

/**
 * Core brand-analysis routine, scoped to the EXACT connected account.
 * 1. Decrypt that account's token and fetch its image posts (skip videos).
 * 2. Download images, compose an adaptive grid + detail crops, store grid to S3.
 * 3. GPT-4o Vision for intentional brand colors (confidence-gated, no guessing).
 * 4. GPT-4o text analysis of captions for tone / pillars / hashtags.
 * 5. Persist to AccountBrandAnalysis (preserving user overrides — they are not
 *    in `analysisData`), and optionally update BrandProfile + onboarding.
 *
 * Throws on failure so callers (onboarding job / Trigger.dev task) can map the
 * error to their own status model.
 */
export async function analyzeAccountBrand(
  accountId: string,
  options: AnalyzeAccountOptions = {}
): Promise<void> {
  // Fails early with a clear message if the active provider has no API key.
  getChatClient();

  // ── Resolve the exact connected account ────────────────────────────────────
  const account = await db.connectedAccount.findUnique({
    where: { id: accountId },
  });

  if (!account || !account.accessToken || !account.platformUserId) {
    throw new Error("Connected Instagram account not found.");
  }

  const userId = account.userId;
  const accessToken = decrypt(account.accessToken);

  // ── 1. Fetch this account's image posts ────────────────────────────────────
  const posts = await fetchInstagramImagePosts(accessToken, account.platformUserId);
  const captions = posts
    .map((p) => p.caption)
    .filter((c) => c.trim().length > 0);

  // ── 2. Download + compose grid/details, upload grid to S3 ───────────────────
  const feed = await buildFeedImages(posts);

  let feedGridUrl: string | null = null;
  if (feed.gridBuffer) {
    try {
      feedGridUrl = await uploadFeedGrid(account.id, feed.gridBuffer);
    } catch (e) {
      console.warn("[Feed grid upload failed]", (e as Error).message);
    }
  }

  const openai = getChatClient();

  // ── 3 + 4. Vision + caption analysis in parallel ───────────────────────────
  const [vision, captionAnalysis] = await Promise.all([
    analyzeVisuals(openai, feed.gridDataUrl, feed.detailDataUrls, captions),
    analyzeCaptions(openai, captions),
  ]);

  const hasColors = vision.colorConfidence !== "low" && vision.brandColors.length > 0;
  const primaryColor = hasColors ? vision.brandColors[0].hex : null;
  const secondaryColor =
    hasColors && vision.brandColors[1] ? vision.brandColors[1].hex : null;
  const colorPalette = vision.brandColors.map((c) => c.hex);

  // ── 5. Persist to AccountBrandAnalysis (user overrides preserved) ───────────
  const analysisData = {
    inferredTone: captionAnalysis.inferredTone ?? null,
    audienceType: captionAnalysis.audienceType ?? null,
    captionStyle: captionAnalysis.captionStyle ?? null,
    averageCaptionLength: captionAnalysis.averageCaptionLength ?? null,
    averageHashtagCount: captionAnalysis.averageHashtagCount ?? null,
    contentPillars: captionAnalysis.contentPillars ?? [],
    commonHashtags: captionAnalysis.commonHashtags ?? [],
    ctaStyle: captionAnalysis.ctaStyle ?? null,
    postingFrequency: captionAnalysis.postingFrequency ?? null,
    colorPalette,
    brandColors: vision.brandColors,
    colorConfidence: vision.colorConfidence,
    colorAnalysisNote: vision.colorAnalysisNote,
    designElements: vision.designElements,
    visualStyle: vision.visualStyle || null,
    feedGridUrl,
    analysisSummary: captionAnalysis.analysisSummary ?? null,
    rawAnalysis: {
      vision,
      captionAnalysis,
      imageCount: feed.imageCount,
    } as unknown as Prisma.InputJsonValue,
    lastAnalyzedAt: new Date(),
  };

  await db.accountBrandAnalysis.upsert({
    where: { accountId: account.id },
    update: analysisData,
    create: { accountId: account.id, ...analysisData },
  });

  // ── 6. Onboarding-only: seed BrandProfile + advance to Review ───────────────
  if (options.advanceOnboarding) {
    await db.brandProfile.update({
      where: { userId },
      data: {
        aiSummary: captionAnalysis.analysisSummary ?? undefined,
        visualStyle: vision.visualStyle || undefined,
        primaryColor,
        secondaryColor,
        colorConfidence: vision.colorConfidence,
        contentStyles: captionAnalysis.contentPillars ?? [],
        onboardingStep: 4,
      },
    });
  }
}

/** Map an analysis error to a user-facing message. */
export function analysisErrorMessage(err: unknown): string {
  if (err instanceof NoPostsError) {
    return "No posts found on your Instagram account. Please ensure your account has posts.";
  }
  if (err instanceof NoImagePostsError) {
    return "We couldn't find any image posts to analyze (only videos/reels). Add some image posts or set up your brand manually.";
  }
  return "Analysis failed. This may be a temporary issue - please try again.";
}

/**
 * Onboarding analysis job: runs the core analysis with onboarding side-effects
 * and tracks progress in `AnalysisJob` (polled by the onboarding UI).
 */
export async function runInstagramAnalysisJob(jobId: string, accountId: string) {
  await db.analysisJob.update({
    where: { id: jobId },
    data: { status: "processing" },
  });

  try {
    await analyzeAccountBrand(accountId, { advanceOnboarding: true });
    await db.analysisJob.update({
      where: { id: jobId },
      data: { status: "complete" },
    });
  } catch (err) {
    console.error("[Instagram Analysis Job Failed]", (err as Error).message);
    await db.analysisJob.update({
      where: { id: jobId },
      data: { status: "failed", error: analysisErrorMessage(err) },
    });
  }
}
