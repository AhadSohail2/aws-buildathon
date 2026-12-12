import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";

/**
 * PUT/DELETE /api/content-plans/items/[itemId]
 *
 * Edit or remove a single plan item from the planner's edit dialog. Ownership
 * is enforced through the parent plan's `userId`. POSTED items are read-only
 * (their post already went live), so they can be neither edited nor deleted.
 */

const CONTENT_TYPES = ["image_post", "carousel", "text_only", "reel"] as const;
const STATUSES = [
  "PENDING",
  "GENERATED",
  "POSTED",
  "COMPLETED",
  "SKIPPED",
] as const;

const updateSchema = z
  .object({
    topic: z.string().trim().min(1).max(300).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    contentType: z.enum(CONTENT_TYPES).optional(),
    caption: z.string().trim().max(5000).nullable().optional(),
    hashtags: z.array(z.string()).optional(),
    suggestedCTA: z.string().trim().max(500).nullable().optional(),
    status: z.enum(STATUSES).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, {
    message: "No fields to update.",
  });

function normalizeHashtags(tags: string[]): string[] {
  return tags
    .map((t) => t.replace(/^#+/, "").trim())
    .filter(Boolean)
    .slice(0, 15);
}

/** Load an item and assert it belongs to the signed-in user. */
async function loadOwnedItem(itemId: string, userId: string) {
  return db.contentPlanItem.findFirst({
    where: { id: itemId, plan: { userId } },
  });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ itemId: string }> }
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { itemId } = await params;
  const parsed = updateSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request." },
      { status: 400 }
    );
  }
  const body = parsed.data;

  const existing = await loadOwnedItem(itemId, session.user.id);
  if (!existing) {
    return NextResponse.json({ error: "Item not found." }, { status: 404 });
  }
  if (existing.status === "POSTED") {
    return NextResponse.json(
      { error: "This item has already been posted and cannot be edited." },
      { status: 409 }
    );
  }

  const data: Prisma.ContentPlanItemUpdateInput = {};
  if (body.topic !== undefined) data.topic = body.topic;
  if (body.description !== undefined) data.description = body.description;
  if (body.contentType !== undefined) data.contentType = body.contentType;
  if (body.caption !== undefined) data.caption = body.caption;
  if (body.suggestedCTA !== undefined) data.suggestedCTA = body.suggestedCTA;
  if (body.status !== undefined) data.status = body.status;
  if (body.hashtags !== undefined) {
    data.hashtags = normalizeHashtags(body.hashtags) as Prisma.InputJsonValue;
  }

  const item = await db.contentPlanItem.update({
    where: { id: itemId },
    data,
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
    },
  });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ itemId: string }> }
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { itemId } = await params;

  const existing = await loadOwnedItem(itemId, session.user.id);
  if (!existing) {
    return NextResponse.json({ error: "Item not found." }, { status: 404 });
  }
  if (existing.status === "POSTED") {
    return NextResponse.json(
      { error: "This item has already been posted and cannot be deleted." },
      { status: 409 }
    );
  }

  // GeneratedPost.planItemId is ON DELETE SET NULL, so any linked draft survives
  // with its plan link cleared.
  await db.contentPlanItem.delete({ where: { id: itemId } });

  return NextResponse.json({ success: true });
}
