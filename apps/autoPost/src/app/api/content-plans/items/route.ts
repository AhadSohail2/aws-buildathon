import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Platform, Prisma } from "@prisma/client";
import { formatPlatformName } from "@/lib/ai/platform-constraints";

/**
 * POST /api/content-plans/items
 *
 * Create a single custom plan item from the planner's empty-day "+ Add" cell.
 * Items are attached to a ContentPlan for the account — the most recent plan is
 * reused, or a lightweight "Custom items" plan is created on demand so manual
 * items don't require a full generated plan to exist first.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CONTENT_TYPES = ["image_post", "carousel", "text_only", "reel"] as const;

const bodySchema = z.object({
  accountId: z.string().min(1, "accountId is required."),
  scheduledDate: z.string().regex(DATE_RE, "scheduledDate must be YYYY-MM-DD."),
  topic: z.string().trim().min(1, "Topic is required.").max(300),
  description: z.string().trim().max(2000).optional(),
  contentType: z.enum(CONTENT_TYPES).optional(),
  caption: z.string().trim().max(5000).optional(),
  hashtags: z.array(z.string()).optional(),
  suggestedCTA: z.string().trim().max(500).optional(),
});

function normalizeHashtags(tags: string[] | undefined): string[] {
  if (!Array.isArray(tags)) return [];
  return tags
    .map((t) => t.replace(/^#+/, "").trim())
    .filter(Boolean)
    .slice(0, 15);
}

function customPlanTitle(platform: Platform): string {
  return `Custom items – ${formatPlatformName(platform)}`;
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
  const body = parsed.data;

  const account = await db.connectedAccount.findFirst({
    where: { id: body.accountId, userId: session.user.id, isConnected: true },
    select: { id: true, platform: true },
  });
  if (!account) {
    return NextResponse.json(
      { error: "Account not found or does not belong to you." },
      { status: 404 }
    );
  }

  // Find-or-create the plan this item lives under.
  let plan = await db.contentPlan.findFirst({
    where: { accountId: account.id, userId: session.user.id },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!plan) {
    plan = await db.contentPlan.create({
      data: {
        userId: session.user.id,
        accountId: account.id,
        title: customPlanTitle(account.platform),
      },
      select: { id: true },
    });
  }

  const item = await db.contentPlanItem.create({
    data: {
      planId: plan.id,
      scheduledDate: new Date(`${body.scheduledDate}T00:00:00.000Z`),
      topic: body.topic,
      description: body.description?.trim() || null,
      contentType: body.contentType ?? "image_post",
      caption: body.caption?.trim() || null,
      hashtags: normalizeHashtags(body.hashtags) as Prisma.InputJsonValue,
      suggestedCTA: body.suggestedCTA?.trim() || null,
      status: "PENDING",
    },
  });

  return NextResponse.json({
    item: {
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
    },
  });
}
