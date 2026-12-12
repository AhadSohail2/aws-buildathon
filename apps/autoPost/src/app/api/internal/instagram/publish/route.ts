import { NextResponse } from "next/server";
import { hasInternalSecret } from "@/lib/internal";
import { publishOwnedPost } from "@/lib/internal/instagram-ops";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * POST /api/internal/instagram/publish
 * Body: { userId, postId }
 * Auth: x-internal-secret
 *
 * Publishes a GeneratedPost owned by userId via publishGeneratedPost.
 */
export async function POST(req: Request) {
  if (!hasInternalSecret(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as {
    userId?: unknown;
    postId?: unknown;
  } | null;
  const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
  const postId = typeof body?.postId === "string" ? body.postId.trim() : "";
  if (!userId || !postId) {
    return NextResponse.json(
      { error: "userId and postId are required" },
      { status: 400 },
    );
  }

  try {
    const result = await publishOwnedPost(userId, postId);
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error, post: result.post ?? null },
        { status: result.status },
      );
    }
    return NextResponse.json({
      ok: true,
      platformPostId: result.platformPostId,
      post: result.post,
    });
  } catch (err) {
    console.error("[internal/instagram/publish]", err);
    return NextResponse.json(
      { ok: false, error: (err as Error).message || "Publish failed" },
      { status: 500 },
    );
  }
}
