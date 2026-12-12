import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

interface ScheduleBody {
  scheduledFor?: string;
}

/**
 * POST /api/posts/[id]/schedule
 *
 * Schedule a post for automatic publish at a future date/time.
 * Sets status to APPROVED; the publish-due cron (every minute) publishes when due.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as ScheduleBody;
  const scheduledForRaw = body.scheduledFor?.trim();

  if (!scheduledForRaw) {
    return NextResponse.json(
      { error: "scheduledFor is required." },
      { status: 400 }
    );
  }

  const scheduledFor = new Date(scheduledForRaw);
  if (Number.isNaN(scheduledFor.getTime())) {
    return NextResponse.json(
      { error: "scheduledFor must be a valid date." },
      { status: 400 }
    );
  }

  const now = new Date();
  if (scheduledFor.getTime() <= now.getTime()) {
    return NextResponse.json(
      { error: "Scheduled time must be in the future." },
      { status: 400 }
    );
  }

  const post = await db.generatedPost.findFirst({
    where: { id, userId: session.user.id },
    include: { account: { select: { platform: true } } },
  });

  if (!post) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  if (post.status === "UPLOADED" || post.status === "DELETED") {
    return NextResponse.json(
      { error: "This post can no longer be scheduled." },
      { status: 400 }
    );
  }

  if (!post.imageUrl) {
    return NextResponse.json(
      { error: "Post needs an image before it can be scheduled." },
      { status: 400 }
    );
  }

  if (post.account.platform !== "INSTAGRAM") {
    return NextResponse.json(
      {
        error:
          "Scheduling is only available for Instagram right now.",
      },
      { status: 400 }
    );
  }

  await db.approvalToken.updateMany({
    where: { postId: id, usedAt: null },
    data: { usedAt: new Date(), actionTaken: "APPROVED" },
  });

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
