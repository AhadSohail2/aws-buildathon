import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { generatePost, PostGenerationError } from "@/lib/ai/generate-post";

/**
 * POST /api/content-plans/items/[itemId]/generate-post
 *
 * Turn a plan item into a real AI draft. Reuses the shared generatePost()
 * pipeline (CONTENT_PLAN reason): it loads the item as a brief via planItemId,
 * writes a GeneratedPost(DRAFT) linked back to the item, and flips the item to
 * GENERATED. Returns the new post id so the planner can deep-link to Posts.
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ itemId: string }> }
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { itemId } = await params;

  const item = await db.contentPlanItem.findFirst({
    where: { id: itemId, plan: { userId: session.user.id } },
    include: { plan: { select: { accountId: true } } },
  });
  if (!item) {
    return NextResponse.json({ error: "Item not found." }, { status: 404 });
  }
  if (!item.topic) {
    return NextResponse.json(
      { error: "Add a topic before generating a post." },
      { status: 400 }
    );
  }
  if (item.status === "POSTED" || item.status === "COMPLETED") {
    return NextResponse.json(
      { error: "This item has already been posted." },
      { status: 409 }
    );
  }

  try {
    const result = await generatePost({
      userId: session.user.id,
      accountId: item.plan.accountId,
      planItemId: item.id,
      generationReason: "CONTENT_PLAN",
      scheduledFor: item.scheduledDate ?? undefined,
    });

    return NextResponse.json({
      postId: result.post.id,
      status: "GENERATED",
      imageUrl: result.imageUrl,
      caption: result.captionResult.caption,
      hashtags: result.captionResult.hashtags,
      cta: result.captionResult.cta,
    });
  } catch (err) {
    const genErr = err as PostGenerationError;
    console.error("[content-plans/generate-post]", genErr.message);
    return NextResponse.json(
      { error: genErr.message, postId: genErr.postId ?? undefined },
      { status: 500 }
    );
  }
}
