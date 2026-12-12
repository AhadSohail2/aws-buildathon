import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * DELETE /api/posts/[id]
 *
 * Soft-delete a post by setting its status to DELETED. The posts list query
 * (src/app/api/posts/route.ts) already filters `status != DELETED`, so the post
 * disappears everywhere while its record (and any platform history) is kept.
 * Already-published posts cannot be deleted.
 */
export async function DELETE(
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
  if (post.status === "UPLOADED") {
    return NextResponse.json(
      { error: "Published posts can't be deleted." },
      { status: 400 }
    );
  }

  await db.generatedPost.update({
    where: { id },
    data: { status: "DELETED" },
  });

  return NextResponse.json({ success: true });
}
