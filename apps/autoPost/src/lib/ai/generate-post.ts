import { randomUUID } from "crypto";
import { format } from "date-fns";
import { db } from "@/lib/db";
import type { GenerationReason, GeneratedPost, PostStatus } from "@prisma/client";
import { z } from "zod";
import { generateImage, generateText, parseJsonResponse } from "./call";
import { getAIProvider } from "./provider";
import { uploadBuffer } from "@/lib/s3";
import { renderBrandCard } from "@/lib/products/render-post";
import { AIError } from "./types";
import {
  buildContextBlock,
  loadGenerationContext,
  type GenerationContextData,
  type PostBrief,
} from "./context";
import {
  formatPlatformName,
  getPlatformConstraints,
} from "./platform-constraints";

const captionOutputSchema = z.object({
  caption: z.string().min(1),
  hashtags: z.array(z.string()),
  cta: z.string(),
});

export type CaptionOutput = z.infer<typeof captionOutputSchema>;

/**
 * Brand-data confidence tier that drives the image-prompt strategy:
 *  1 = full brand signal → GPT-4o art-directed prompt.
 *  2 = partial signal → GPT-4o prompt with safe defaults + a UI warning.
 *  3 = no usable signal → fixed minimal fallback prompt (no Stage 1 call).
 */
export type BrandTier = 1 | 2 | 3;

export class PostGenerationError extends Error {
  constructor(
    message: string,
    readonly postId: string | null = null,
    readonly cause?: unknown
  ) {
    super(message);
    this.name = "PostGenerationError";
  }
}

export interface GeneratePostInput {
  userId: string;
  accountId: string;
  generationReason: GenerationReason;
  scheduledFor?: Date;
  planItemId?: string | null;
  /** Manual topic (AI Studio). Skips auto topic detection when set. */
  topic?: string;
  /** Extra creative direction appended to prompts. */
  instructions?: string;
  timezone?: string;
}

export interface GeneratePostResult {
  post: GeneratedPost;
  topic: string;
  imagePrompt: string;
  captionResult: CaptionOutput;
  /** Brand-data tier used for this generation (1 best … 3 fallback). */
  brandTier: BrandTier;
  /** Set on Tier 2 when brand data was incomplete, or when the branded template replaced the AI image. */
  warning?: string;
  /** Permanent S3 URL of the generated image (null only on failure paths). */
  imageUrl: string | null;
}

function storageKey(
  userId: string,
  accountId: string,
  scheduledFor: Date
): string {
  const date = format(scheduledFor, "yyyy-MM-dd");
  return `generated-posts/${userId}/${accountId}/${date}-${randomUUID()}.jpg`;
}

function normalizeHashtags(tags: string[]): string[] {
  return tags.map((t) => t.replace(/^#+/, "").trim()).filter(Boolean);
}

async function determineTopic(
  ctx: GenerationContextData,
  userId: string,
  manualTopic?: string
): Promise<{ topic: string; brief: PostBrief | null }> {
  if (manualTopic?.trim()) {
    return { topic: manualTopic.trim(), brief: ctx.brief };
  }

  if (ctx.brief) {
    return { topic: ctx.brief.topic, brief: ctx.brief };
  }

  const pillars = Array.isArray(ctx.analysis?.contentPillars)
    ? (ctx.analysis.contentPillars as string[])
    : Array.isArray(ctx.brandProfile.contentStyles)
      ? (ctx.brandProfile.contentStyles as string[])
      : [];

  const result = await generateText(
    {
      system:
        "You are a social media strategist. Suggest one specific, engaging post topic as a single sentence. Return only the topic sentence, no quotes or preamble.",
      prompt: [
        `Niche: ${ctx.resolved.niche}`,
        `Brand: ${ctx.resolved.brandName}`,
        pillars.length ? `Recent content themes: ${pillars.join(", ")}` : null,
        `Today is ${ctx.dayOfWeek}.`,
        ctx.instructions ? `Additional direction: ${ctx.instructions}` : null,
      ]
        .filter(Boolean)
        .join("\n"),
      temperature: 0.8,
      maxTokens: 120,
    },
    { userId }
  );

  const topic = result.text.trim().replace(/^["']|["']$/g, "");
  if (!topic) {
    throw new AIError("Topic determination returned empty text.", "text");
  }

  return { topic, brief: null };
}

function buildCaptionSystemPrompt(ctx: GenerationContextData): string {
  const constraints = getPlatformConstraints(ctx.platform);
  const platform = formatPlatformName(ctx.platform);

  return [
    `You write ${platform}-optimized social media posts.`,
    "Match the brand voice exactly. Be specific, not generic.",
    constraints.hashtagGuidance,
  ].join(" ");
}

function buildCaptionUserPrompt(
  ctx: GenerationContextData,
  topic: string,
  brief: PostBrief | null
): string {
  const constraints = getPlatformConstraints(ctx.platform);
  const platform = formatPlatformName(ctx.platform);
  const contextBlock = buildContextBlock(ctx);

  const briefLines = brief
    ? [
        `Topic: ${brief.topic}`,
        brief.description ? `Brief: ${brief.description}` : null,
        brief.suggestedCta ? `Suggested CTA: ${brief.suggestedCta}` : null,
        brief.captionDraft
          ? `Starting draft caption (use as the base — refine and improve it, keep the brand voice): ${brief.captionDraft}`
          : null,
      ].filter(Boolean)
    : [`Topic: ${topic}`];

  return [
    contextBlock,
    "",
    ...briefLines,
    ctx.instructions ? `Extra instructions: ${ctx.instructions}` : null,
    "",
    `Write a ${platform}-optimized post about the topic above.`,
    `Platform character limit for caption (excluding hashtags): ${constraints.captionLimit}.`,
    "Return ONLY valid JSON with no markdown:",
    '{"caption":"...","hashtags":["tag1","tag2"],"cta":"..."}',
    "Hashtags must be strings without the # prefix.",
    "The CTA should also be woven naturally into the caption.",
  ]
    .filter(Boolean)
    .join("\n");
}

async function generateCaption(
  ctx: GenerationContextData,
  topic: string,
  brief: PostBrief | null,
  userId: string,
  postId: string | null
): Promise<{ output: CaptionOutput; tokensUsed: number | null; latencyMs: number }> {
  const system = buildCaptionSystemPrompt(ctx);
  const userPrompt = buildCaptionUserPrompt(ctx, topic, brief);

  const attempt = async (strict: boolean) => {
    const result = await generateText(
      {
        system,
        prompt: strict
          ? `${userPrompt}\n\nCRITICAL: Respond with a single raw JSON object only. No markdown fences, no commentary.`
          : userPrompt,
        jsonMode: true,
        temperature: 0.7,
        maxTokens: 1500,
      },
      { userId, postId }
    );

    const parsed = parseJsonResponse<Record<string, unknown>>(result.text);
    const output = captionOutputSchema.parse({
      caption: parsed.caption,
      cta: parsed.cta,
      hashtags: normalizeHashtags(
        Array.isArray(parsed.hashtags)
          ? parsed.hashtags.filter((t): t is string => typeof t === "string")
          : []
      ),
    });

    const constraints = getPlatformConstraints(ctx.platform);
    if (output.caption.length > constraints.captionLimit) {
      output.caption = output.caption.slice(0, constraints.captionLimit - 3) + "...";
    }

    return { output, tokensUsed: result.tokensUsed, latencyMs: result.latencyMs };
  };

  try {
    return await attempt(false);
  } catch (firstErr) {
    try {
      return await attempt(true);
    } catch (secondErr) {
      throw new PostGenerationError(
        "Caption generation failed after retry.",
        postId,
        secondErr ?? firstErr
      );
    }
  }
}

/** imageProvider value for posts whose image is the branded template card. */
export const TEMPLATE_IMAGE_PROVIDER = "brand-template";
const TEMPLATE_FALLBACK_WARNING =
  "AI image generation is unavailable right now (Gemini image quota), so this post uses your branded template image.";

const NO_TEXT_CLAUSE = "No text, no words, no letters in the image.";
const MAX_IMAGE_PROMPT_LEN = 800;

const TIER2_WARNING =
  "Some brand profile fields are incomplete. Results may not fully match your brand. Complete your brand profile for better results.";

/** Fixed Tier-3 fallback: a safe, tasteful editorial look (no Stage 1 call). */
const TIER3_IMAGE_PROMPT =
  "Clean editorial minimal composition, neutral cream and white tones, generous whitespace, " +
  "soft natural diffused lighting, professional photography aesthetic. " +
  NO_TEXT_CLAUSE;

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string");
}

interface BrandTierInfo {
  tier: BrandTier;
  warning?: string;
}

/**
 * Classify how much usable brand signal we have for image direction.
 * Reads RAW analysis/profile fields (not the defaulted `resolved.*`) so a
 * generic default like "modern" doesn't masquerade as real brand data.
 */
function resolveBrandTier(ctx: GenerationContextData): BrandTierInfo {
  const a = ctx.analysis;
  const confidence =
    a?.colorConfidence ?? ctx.brandProfile.colorConfidence ?? null;

  const hasColors = ctx.resolved.colorPalette.length > 0;
  const hasStyle = Boolean(a?.visualStyle || ctx.brandProfile.visualStyle);
  const hasDesign = asStringArray(a?.designElements).length > 0;
  const hasVoice = Boolean(
    a?.inferredTone || a?.analysisSummary || ctx.brandProfile.aiSummary
  );

  // Tier 3 — the analyst was unsure, or there is essentially no brand signal.
  if (
    confidence === "low" ||
    (!a && !hasColors && !hasStyle && !hasVoice && !hasDesign)
  ) {
    return { tier: 3 };
  }

  // Tier 1 — strong, complete signal.
  if (confidence === "high" && hasColors && hasStyle) {
    return { tier: 1 };
  }

  // Tier 2 — partial (medium confidence, or some key fields missing).
  return { tier: 2, warning: TIER2_WARNING };
}

const IMAGE_PROMPT_SYSTEM = `You are an expert art director who writes prompts for an AI image model to create scroll-stopping social media visuals for a specific brand.

Convert the brand identity and the post topic into ONE vivid, concrete image-generation prompt.

Hard rules:
- Describe the VISUAL TREATMENT, never the literal topic text. Translate the topic's feeling/theme into a tangible scene, object, texture, or set-up that suits the brand.
- Be concrete and specific. Name the subject/scene, composition & framing, medium (e.g. editorial photograph, studio flat-lay, 3D render, risograph), lighting, the exact color palette (use the brand colors given), mood, and finish/post-processing.
- Avoid empty filler ("beautiful", "high quality", "amazing"). Every phrase must add visual information a renderer can act on.
- One paragraph, under 700 characters.
- Do NOT include the brand name, logos, slogans, or any words meant to appear in the image.
- End with exactly this sentence: "${NO_TEXT_CLAUSE}"

Return ONLY the prompt text.`;

/** Serialize brand signal into the Stage-1 user prompt, with Tier-2 defaults. */
function buildImagePromptInput(
  ctx: GenerationContextData,
  topic: string,
  tier: BrandTier
): string {
  const a = ctx.analysis;
  const r = ctx.resolved;
  const colors = r.colorPalette;
  const designElements = asStringArray(a?.designElements);
  const pillars = asStringArray(
    a?.contentPillars ?? ctx.brandProfile.contentStyles
  );

  const colorLine = colors.length
    ? `Brand color palette (use these): ${colors.join(", ")}`
    : "Brand color palette: cream white (#F5F1E8) with charcoal (#2B2B2B) accents";

  return [
    `Brand visual style: ${r.visualStyle || "minimal, editorial"}`,
    `Brand mood / tone: ${r.tone || "minimal"}`,
    "Editing / finish: clean, neutral, true-to-life color",
    "Preferred composition: centered, generous negative space",
    colorLine,
    designElements.length
      ? `Recurring brand design elements: ${designElements.join("; ")}`
      : null,
    `Brand niche: ${r.niche}`,
    a?.audienceType ? `Target audience: ${a.audienceType}` : null,
    pillars.length ? `Content themes: ${pillars.slice(0, 6).join(", ")}` : null,
    "",
    `Post topic (translate its feeling into a visual — do NOT render any text): ${topic}`,
    ctx.instructions ? `User art direction (honor this): ${ctx.instructions}` : null,
    tier === 2
      ? "Note: brand data is partial — lean on the defaults above to keep it on-brand and tasteful."
      : null,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

/**
 * Stage 1 — GPT-4o translates brand identity into a single image-generation prompt.
 * Enforces the no-text clause and the length cap defensively.
 */
async function buildImagePromptViaGPT(
  ctx: GenerationContextData,
  topic: string,
  tier: BrandTier,
  userId: string,
  postId: string | null
): Promise<string> {
  const result = await generateText(
    {
      system: IMAGE_PROMPT_SYSTEM,
      prompt: buildImagePromptInput(ctx, topic, tier),
      temperature: 0.7,
      maxTokens: 400,
    },
    { userId, postId }
  );

  let prompt = result.text.trim().replace(/^["']|["']$/g, "").trim();
  if (!prompt) {
    return buildImagePromptDeterministic(ctx, topic);
  }
  if (!prompt.includes(NO_TEXT_CLAUSE)) {
    prompt = `${prompt} ${NO_TEXT_CLAUSE}`;
  }
  if (prompt.length > MAX_IMAGE_PROMPT_LEN) {
    const room = MAX_IMAGE_PROMPT_LEN - NO_TEXT_CLAUSE.length - 1;
    prompt = `${prompt.slice(0, room).trim()} ${NO_TEXT_CLAUSE}`;
  }
  return prompt;
}

/** Deterministic fallback used when the Stage-1 GPT call fails. */
function buildImagePromptDeterministic(
  ctx: GenerationContextData,
  topic: string
): string {
  const { resolved: r } = ctx;
  const colors =
    r.colorPalette.length > 0
      ? r.colorPalette.join(", ")
      : "cream white and charcoal";

  return [
    `A ${r.visualStyle || "minimal editorial"} image for a ${r.niche} brand.`,
    `Color palette: ${colors}.`,
    `Mood: ${r.tone}.`,
    `Visual theme inspired by: ${topic}.`,
    "Professional composition, soft natural lighting, generous negative space.",
    NO_TEXT_CLAUSE,
  ].join(" ");
}

/**
 * Resolve the final image prompt for a tier. Tier 3 uses the fixed prompt;
 * Tiers 1 & 2 use GPT-4o, falling back to the deterministic prompt on error so
 * a Stage-1 hiccup never wastes the (already-paid-for) image generation.
 */
async function resolveImagePrompt(
  ctx: GenerationContextData,
  topic: string,
  tier: BrandTier,
  userId: string,
  postId: string | null
): Promise<string> {
  if (tier === 3) return TIER3_IMAGE_PROMPT;
  try {
    return await buildImagePromptViaGPT(ctx, topic, tier, userId, postId);
  } catch (e) {
    console.error(
      "[generate-post] image-prompt GPT failed; using deterministic fallback:",
      (e as Error).message
    );
    return buildImagePromptDeterministic(ctx, topic);
  }
}

/**
 * Mark the source content-plan item as GENERATED once a draft exists for it.
 * Best-effort: a failure here never fails the (successful) generation. Skips
 * items already in a terminal state (POSTED/COMPLETED) so we never regress them.
 */
async function markPlanItemGenerated(planItemId: string): Promise<void> {
  try {
    await db.contentPlanItem.updateMany({
      where: {
        id: planItemId,
        status: { notIn: ["POSTED", "COMPLETED"] },
      },
      data: { status: "GENERATED" },
    });
  } catch (e) {
    console.error(
      "[generate-post] failed to mark plan item GENERATED:",
      (e as Error).message
    );
  }
}

async function createFailedPost(
  input: GeneratePostInput,
  ctx: GenerationContextData | null,
  errorMessage: string,
  planItemId: string | null
): Promise<string> {
  const post = await db.generatedPost.create({
    data: {
      userId: input.userId,
      accountId: input.accountId,
      planItemId,
      status: "FAILED" satisfies PostStatus,
      source: "AI",
      generationReason: input.generationReason,
      scheduledFor: ctx?.scheduledFor ?? input.scheduledFor ?? new Date(),
      description: errorMessage,
    },
  });
  return post.id;
}

/**
 * Full post generation pipeline (Feature 8.3):
 * load context → topic → caption (JSON + retry) → gpt-image →
 * persist GeneratedPost(DRAFT) + metadata.
 */
export async function generatePost(
  input: GeneratePostInput
): Promise<GeneratePostResult> {
  let ctx: GenerationContextData | null = null;
  let planItemId: string | null = input.planItemId ?? null;

  try {
    ctx = await loadGenerationContext({
      userId: input.userId,
      accountId: input.accountId,
      scheduledFor: input.scheduledFor,
      planItemId: input.planItemId,
      timezone: input.timezone,
      instructions: input.instructions,
    });

    const { topic, brief } = await determineTopic(ctx, input.userId, input.topic);
    planItemId = brief?.planItemId ?? planItemId;

    const draft = await db.generatedPost.create({
      data: {
        userId: input.userId,
        accountId: input.accountId,
        planItemId,
        status: "DRAFT",
        source: "AI",
        generationReason: input.generationReason,
        scheduledFor: ctx.scheduledFor,
        title: topic.slice(0, 200),
      },
    });

    const tierInfo = resolveBrandTier(ctx);

    // Stage 1 (image prompt) and Stage 3 (caption) are independent — run them
    // together to cut latency. `resolveImagePrompt` is resilient and never
    // throws, so a Promise.all rejection can only come from the caption stage.
    let captionResult: CaptionOutput;
    let textTokens: number | null = null;
    let textLatency = 0;
    let imagePrompt: string;

    try {
      const [caption, prompt] = await Promise.all([
        generateCaption(ctx, topic, brief, input.userId, draft.id),
        resolveImagePrompt(ctx, topic, tierInfo.tier, input.userId, draft.id),
      ]);
      captionResult = caption.output;
      textTokens = caption.tokensUsed;
      textLatency = caption.latencyMs;
      imagePrompt = prompt;
    } catch (err) {
      await db.generatedPost.update({
        where: { id: draft.id },
        data: {
          status: "FAILED",
          description: (err as Error).message,
        },
      });
      throw err;
    }

    const constraints = getPlatformConstraints(ctx.platform);
    const key = storageKey(input.userId, input.accountId, ctx.scheduledFor);

    let imageUrl: string | undefined;
    let imageProvider = "";
    let imageLatency = 0;
    let templateFallback = false;

    try {
      const image = await generateImage(
        {
          prompt: imagePrompt,
          size: constraints.imageSize,
          quality: "medium",
          storageKey: key,
          resizeTo: constraints.outputDimensions,
        },
        { userId: input.userId, postId: draft.id }
      );
      imageUrl = image.imageUrl;
      imageProvider = image.provider;
      imageLatency = image.latencyMs;
    } catch (err) {
      // AI image generation unavailable (e.g. Gemini image quota used up):
      // fall back to a branded template card so the post is still usable.
      console.error(
        "[generate-post] image generation failed; using branded template:",
        (err as Error).message
      );
      try {
        const started = Date.now();
        const card = await renderBrandCard({
          brandName: ctx.resolved.brandName,
          headline: topic,
          accentColor: ctx.resolved.primaryColor,
          whatsappNumber: process.env.STORE_WHATSAPP_NUMBER?.trim() || null,
          width: constraints.outputDimensions.width,
          height: constraints.outputDimensions.height,
        });
        imageUrl = await uploadBuffer(key, card, "image/jpeg");
        imageProvider = TEMPLATE_IMAGE_PROVIDER;
        imageLatency = Date.now() - started;
        templateFallback = true;
      } catch (templateErr) {
        console.error(
          "[generate-post] template fallback failed:",
          (templateErr as Error).message
        );
      }
    }

    if (!imageUrl) {
      const err = new Error("Image generation failed and the template fallback did not render.");
      await db.generatedPost.update({
        where: { id: draft.id },
        data: {
          status: "FAILED",
          caption: captionResult.caption,
          hashtags: captionResult.hashtags,
          cta: captionResult.cta,
          imagePrompt,
          description: err.message,
        },
      });
      throw new PostGenerationError(err.message, draft.id, err);
    }

    const post = await db.generatedPost.update({
      where: { id: draft.id },
      data: {
        caption: captionResult.caption,
        hashtags: captionResult.hashtags,
        cta: captionResult.cta,
        imageUrl,
        imagePrompt,
        imageStyle: ctx.resolved.visualStyle,
        imageProvider,
      },
    });

    await db.generatedPostMetadata.create({
      data: {
        postId: post.id,
        provider: getAIProvider().name,
        model: getAIProvider().defaultTextModel,
        tokensUsed: textTokens,
        latencyMs: textLatency + imageLatency,
        generationExplanation: `Topic: ${topic} (brand tier ${tierInfo.tier})`,
      },
    });

    // Reflect that this plan item now has a generated draft (planner + agent).
    if (planItemId) {
      await markPlanItemGenerated(planItemId);
    }

    return {
      post,
      topic,
      imagePrompt,
      captionResult,
      brandTier: tierInfo.tier,
      warning: templateFallback
        ? [TEMPLATE_FALLBACK_WARNING, tierInfo.warning].filter(Boolean).join(" ")
        : tierInfo.warning,
      imageUrl,
    };
  } catch (err) {
    if (err instanceof PostGenerationError && err.postId) {
      throw err;
    }

    const postId = await createFailedPost(
      input,
      ctx,
      (err as Error).message,
      planItemId
    );
    throw new PostGenerationError((err as Error).message, postId, err);
  }
}
