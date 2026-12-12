import { NextResponse } from "next/server";
import { hasInternalSecret } from "@/lib/internal";
import {
  draftTopicPost,
  serializeGeneratedPost,
} from "@/lib/internal/instagram-ops";
import { PostGenerationError } from "@/lib/ai/generate-post";
import { ProductPostError } from "@/lib/products/create-post";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * POST /api/internal/instagram/draft-topic
 * Body: { userId, topic?: string }
 * Auth: x-internal-secret
 *
 * Creates a DRAFT via generatePost (optional topic). Does not publish.
 */
export async function POST(req: Request) {
  if (!hasInternalSecret(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as {
    userId?: unknown;
    topic?: unknown;
  } | null;
  const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
  const topic = typeof body?.topic === "string" ? body.topic.trim() : undefined;
  if (!userId) {
    return NextResponse.json({ error: "userId is required" }, { status: 400 });
  }

  try {
    const result = await draftTopicPost(userId, topic);
    return NextResponse.json({
      ok: true,
      ...serializeGeneratedPost(result.post),
      imageUrl: result.imageUrl ?? result.post.imageUrl,
      caption: result.captionResult.caption,
      hashtags: result.captionResult.hashtags,
      cta: result.captionResult.cta,
      topic: result.topic,
      warning: result.warning,
    });
  } catch (err) {
    if (err instanceof ProductPostError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    if (err instanceof PostGenerationError) {
      return NextResponse.json(
        { ok: false, error: err.message, postId: err.postId },
        { status: 502 },
      );
    }
    console.error("[internal/instagram/draft-topic]", err);
    return NextResponse.json(
      { ok: false, error: (err as Error).message || "Draft failed" },
      { status: 500 },
    );
  }
}
