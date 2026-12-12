import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { publishGeneratedPost } from "@/lib/agent/publish-post";

/**
 * POST /api/posts/[id]/publish-now
 *
 * Explicit, immediate publish (separate from approve, which only schedules).
 * Closes any open approval token, then publishes via the shared publish routine
 * which moves the post to UPLOADED on success / FAILED on error.
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  const post = await db.generatedPost.findFirst({
    where: { id, userId: session.user.id },
    include: { account: { select: { platform: true } } },
  });
  if (!post) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  if (post.account.platform !== "INSTAGRAM") {
    return NextResponse.json(
      {
        error:
          "Publishing is only available for Instagram right now. Save as draft instead.",
      },
      { status: 400 }
    );
  }

  // Close any outstanding approval token so the approval-timer can't double-post.
  await db.approvalToken.updateMany({
    where: { postId: id, usedAt: null },
    data: { usedAt: new Date(), actionTaken: "APPROVED" },
  });

  const outcome = await publishGeneratedPost(id);

  if (!outcome.ok) {
    return NextResponse.json(
      {
        error: outcome.error,
        kind: outcome.kind,
        retryable: outcome.retryable,
      },
      { status: outcome.kind === "NOT_PUBLISHABLE" ? 400 : 502 }
    );
  }

  return NextResponse.json({
    success: true,
    postId: outcome.post.id,
    platformPostId: outcome.platformPostId,
    status: outcome.post.status.toLowerCase(),
  });
}
