import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * POST /api/posts/[id]/approve
 *
 * In-app approval. Unlike the email approve link (which publishes immediately),
 * this only marks the post APPROVED and lets the backend auto-publish it when
 * its `scheduledFor` time arrives (see trigger/publish-due.ts). The user is
 * never asked again.
 *
 * - Any open approval token is marked used (APPROVED) so the NOTIFY_AND_WAIT
 *   approval-timer can't also auto-post.
 * - If the post has no `scheduledFor` (or it is already in the past), we set it
 *   to now so the sweeper picks it up on its next run.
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
    select: { id: true, status: true, scheduledFor: true },
  });
  if (!post) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }
  if (post.status === "UPLOADED" || post.status === "DELETED") {
    return NextResponse.json(
      { error: "This post can no longer be approved." },
      { status: 400 }
    );
  }

  // Close any outstanding approval token so the approval-timer skips this post.
  await db.approvalToken.updateMany({
    where: { postId: id, usedAt: null },
    data: { usedAt: new Date(), actionTaken: "APPROVED" },
  });

  const now = new Date();
  const scheduledFor =
    post.scheduledFor && post.scheduledFor.getTime() > now.getTime()
      ? post.scheduledFor
      : now;

  const updated = await db.generatedPost.update({
    where: { id },
    data: { status: "APPROVED", scheduledFor },
  });

  return NextResponse.json({
    success: true,
    status: updated.status.toLowerCase(),
    scheduledFor: updated.scheduledFor,
  });
}
