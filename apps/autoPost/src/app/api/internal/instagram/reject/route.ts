import { NextResponse } from "next/server";
import { hasInternalSecret } from "@/lib/internal";
import { rejectOwnedPost } from "@/lib/internal/instagram-ops";

/**
 * POST /api/internal/instagram/reject
 * Body: { userId, postId }
 * Auth: x-internal-secret
 *
 * Marks the post REJECTED. Does not call Instagram.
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
    const result = await rejectOwnedPost(userId, postId);
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: result.status },
      );
    }
    return NextResponse.json({ ok: true, post: result.post });
  } catch (err) {
    console.error("[internal/instagram/reject]", err);
    return NextResponse.json(
      { ok: false, error: (err as Error).message || "Reject failed" },
      { status: 500 },
    );
  }
}
