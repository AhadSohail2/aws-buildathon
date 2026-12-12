import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Platform, Prisma } from "@prisma/client";
import { generateText, parseJsonResponse } from "@/lib/ai/call";
import { loadGenerationContext, buildContextBlock } from "@/lib/ai/context";
import {
  formatPlatformName,
  getPlatformConstraints,
} from "@/lib/ai/platform-constraints";
import { getScheduledDatesInRange } from "@/lib/content-plan/scheduled-dates";

/**
 * POST /api/content-plans/generate
 *
 * AI content-plan generation. Given an account and a date range, derives the
 * concrete posting dates from the account's onboarding schedule, asks GPT-4o to
 * draft one content brief per date (topic / description / caption / hashtags /
 * CTA), and persists a ContentPlan with one ContentPlanItem per date.
 *
 * Items are created as PENDING so the miss-detection agent (which queries
 * PENDING plan items for the day) can pick them up, and so the planner shows
 * them as "planned".
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 30;

const bodySchema = z.object({
  accountId: z.string().min(1, "accountId is required."),
  startDate: z.string().regex(DATE_RE, "startDate must be YYYY-MM-DD."),
  endDate: z.string().regex(DATE_RE, "endDate must be YYYY-MM-DD."),
  title: z.string().trim().max(200).optional(),
  businessContext: z.string().trim().max(2000).optional(),
});

const CONTENT_TYPES = ["image_post", "carousel", "text_only", "reel"] as const;
type ContentType = (typeof CONTENT_TYPES)[number];

const aiItemSchema = z.object({
  scheduledDate: z.string().optional(),
  topic: z.string().min(1),
  description: z.string().optional(),
  contentType: z.string().optional(),
  caption: z.string().optional(),
  hashtags: z.array(z.string()).optional(),
  suggestedCTA: z.string().optional(),
});
const aiOutputSchema = z.object({ items: z.array(aiItemSchema) });

function todayUtcKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysBetweenInclusive(start: string, end: string): number {
  const a = Date.parse(`${start}T00:00:00.000Z`);
  const b = Date.parse(`${end}T00:00:00.000Z`);
  return Math.floor((b - a) / 86_400_000) + 1;
}

function normalizeContentType(value: string | undefined): ContentType {
  const slug = (value ?? "").toLowerCase().trim().replace(/[\s-]+/g, "_");
  return (CONTENT_TYPES as readonly string[]).includes(slug)
    ? (slug as ContentType)
    : "image_post";
}

function normalizeHashtags(tags: string[] | undefined): string[] {
  if (!Array.isArray(tags)) return [];
  return tags
    .map((t) => t.replace(/^#+/, "").trim())
    .filter(Boolean)
    .slice(0, 15);
}

function defaultTitle(startDate: string, platform: Platform): string {
  const d = new Date(`${startDate}T00:00:00.000Z`);
  const month = d.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${month} – ${formatPlatformName(platform)}`;
}

function buildPlanPrompt(
  contextBlock: string,
  platform: Platform,
  scheduledDays: string[],
  businessContext: string | undefined
): string {
  const constraints = getPlatformConstraints(platform);
  const platformName = formatPlatformName(platform);

  return [
    "You are an expert social media strategist. Draft a cohesive content plan",
    `for the brand below on ${platformName}. Vary the angles across the plan`,
    "(educational, behind-the-scenes, social proof, engagement, promotional) so",
    "the feed feels intentional, not repetitive.",
    "",
    "BRAND CONTEXT:",
    contextBlock,
    "",
    businessContext
      ? `BUSINESS CONTEXT (upcoming events / themes to weave in): ${businessContext}`
      : null,
    "",
    `Generate exactly ${scheduledDays.length} content items, one for each of these dates (in order):`,
    scheduledDays.join(", "),
    "",
    "For each item provide:",
    '- "scheduledDate": the date from the list above (YYYY-MM-DD)',
    '- "topic": a short, specific post topic',
    '- "description": a 1-2 sentence creative brief explaining the angle',
    `- "contentType": one of ${CONTENT_TYPES.join(", ")}`,
    `- "caption": a full ${platformName}-ready caption with line breaks and tasteful emojis`,
    '- "hashtags": an array of relevant hashtags WITHOUT the # prefix',
    '- "suggestedCTA": a single call-to-action line',
    "",
    constraints.hashtagGuidance,
    `Keep each caption under ${constraints.captionLimit} characters.`,
    "",
    'Return ONLY valid JSON, no markdown, in this exact shape:',
    '{"items":[{"scheduledDate":"YYYY-MM-DD","topic":"...","description":"...","contentType":"image_post","caption":"...","hashtags":["tag"],"suggestedCTA":"..."}]}',
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request." },
      { status: 400 }
    );
  }
  const { accountId, startDate, endDate, title, businessContext } = parsed.data;

  // Range validation.
  if (endDate < startDate) {
    return NextResponse.json(
      { error: "End date must be on or after the start date." },
      { status: 400 }
    );
  }
  if (startDate < todayUtcKey()) {
    return NextResponse.json(
      { error: "Start date cannot be in the past." },
      { status: 400 }
    );
  }
  if (daysBetweenInclusive(startDate, endDate) > MAX_RANGE_DAYS) {
    return NextResponse.json(
      { error: `A plan can span at most ${MAX_RANGE_DAYS} days.` },
      { status: 400 }
    );
  }

  // Ownership + active schedule.
  const account = await db.connectedAccount.findFirst({
    where: { id: accountId, userId: session.user.id, isConnected: true },
    include: {
      schedules: {
        where: { isActive: true },
        select: { dayOfWeek: true, isActive: true },
      },
    },
  });
  if (!account) {
    return NextResponse.json(
      { error: "Account not found or does not belong to you." },
      { status: 404 }
    );
  }

  const scheduledDays = getScheduledDatesInRange(
    startDate,
    endDate,
    account.schedules
  );
  if (scheduledDays.length === 0) {
    return NextResponse.json(
      {
        error:
          "No posting days fall in this range. Set your posting schedule in onboarding, or widen the range.",
      },
      { status: 400 }
    );
  }

  // Brand context (reuses the generation context loader).
  let contextBlock: string;
  try {
    const ctx = await loadGenerationContext({
      userId: session.user.id,
      accountId: account.id,
    });
    contextBlock = buildContextBlock(ctx);
  } catch (err) {
    return NextResponse.json(
      {
        brandProfileMissing: true,
        error:
          (err as Error).message ??
          "Complete your brand profile before generating a plan.",
      },
      { status: 400 }
    );
  }

  // Ask the model for one brief per scheduled date.
  let aiItems: z.infer<typeof aiItemSchema>[];
  try {
    const prompt = buildPlanPrompt(
      contextBlock,
      account.platform,
      scheduledDays,
      businessContext
    );
    const result = await generateText(
      {
        system:
          "You are a social media strategist who returns only valid JSON content plans.",
        prompt,
        jsonMode: true,
        temperature: 0.8,
        maxTokens: 4000,
      },
      { userId: session.user.id }
    );

    const json = parseJsonResponse<Record<string, unknown>>(result.text);
    aiItems = aiOutputSchema.parse(json).items;
  } catch (err) {
    console.error("[content-plans/generate]", (err as Error).message);
    return NextResponse.json(
      { error: "Plan generation failed. Please try again." },
      { status: 502 }
    );
  }

  if (aiItems.length === 0) {
    return NextResponse.json(
      { error: "The model returned no plan items. Please try again." },
      { status: 502 }
    );
  }

  // Align AI output to the canonical scheduled dates by index — never trust the
  // model's dates over our derived schedule, so items always land on real
  // posting days.
  const itemsData = scheduledDays.map((dateKey, i) => {
    const ai = aiItems[i] ?? aiItems[aiItems.length - 1];
    return {
      scheduledDate: new Date(`${dateKey}T00:00:00.000Z`),
      topic: ai.topic.trim(),
      description: ai.description?.trim() || null,
      contentType: normalizeContentType(ai.contentType),
      caption: ai.caption?.trim() || null,
      hashtags: normalizeHashtags(ai.hashtags) as Prisma.InputJsonValue,
      suggestedCTA: ai.suggestedCTA?.trim() || null,
      status: "PENDING" as const,
    };
  });

  const plan = await db.contentPlan.create({
    data: {
      userId: session.user.id,
      accountId: account.id,
      title: title?.trim() || defaultTitle(startDate, account.platform),
      durationDays: daysBetweenInclusive(startDate, endDate),
      items: { create: itemsData },
    },
    include: { items: { orderBy: { scheduledDate: "asc" } } },
  });

  const items = plan.items.map((item) => ({
    id: item.id,
    planId: item.planId,
    topic: item.topic,
    goal: item.goal,
    description: item.description,
    contentType: item.contentType,
    caption: item.caption,
    hashtags: Array.isArray(item.hashtags) ? item.hashtags : [],
    suggestedCTA: item.suggestedCTA,
    scheduledDate: item.scheduledDate
      ? item.scheduledDate.toISOString().slice(0, 10)
      : null,
    status: item.status,
    generatedPost: null,
  }));

  return NextResponse.json({
    planId: plan.id,
    title: plan.title,
    items,
  });
}
