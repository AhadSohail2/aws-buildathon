import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { publishGeneratedPost } from "@/lib/agent/publish-post";

interface PublishBody {
  postId?: string;
  caption?: string;
  hashtags?: string[];
  cta?: string;
}

function normalizeHashtags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  return tags
    .filter((t): t is string => typeof t === "string")
    .map((t) => t.replace(/^#+/, "").trim())
    .filter(Boolean);
}

/**
 * POST /api/studio/publish
 * Save edits then publish to the connected Instagram account.
 */
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as PublishBody;
  const postId = body.postId?.trim();
  if (!postId) {
    return NextResponse.json({ error: "postId is required." }, { status: 400 });
  }

  const post = await db.generatedPost.findFirst({
    where: { id: postId, userId: session.user.id },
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

  const hashtags = body.hashtags
    ? normalizeHashtags(body.hashtags)
    : normalizeHashtags(post.hashtags);

  await db.generatedPost.update({
    where: { id: postId },
    data: {
      caption: body.caption ?? post.caption,
      hashtags,
      cta: body.cta ?? post.cta,
    },
  });

  const outcome = await publishGeneratedPost(postId);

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
    status: outcome.post.status,
  });
}
