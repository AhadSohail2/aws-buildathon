import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * POST /api/posts/[id]/reject
 *
 * In-app rejection. Marks the post REJECTED and closes any open approval token
 * (REJECTED) so the approval-timer won't auto-post it. Nothing is published and
 * the streak is never touched.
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
    select: { id: true, status: true },
  });
  if (!post) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }
  if (post.status === "UPLOADED" || post.status === "DELETED") {
    return NextResponse.json(
      { error: "This post can no longer be rejected." },
      { status: 400 }
    );
  }

  await db.approvalToken.updateMany({
    where: { postId: id, usedAt: null },
    data: { usedAt: new Date(), actionTaken: "REJECTED" },
  });

  const updated = await db.generatedPost.update({
    where: { id },
    data: { status: "REJECTED" },
  });

  return NextResponse.json({
    success: true,
    status: updated.status.toLowerCase(),
  });
}
