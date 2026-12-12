import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

interface PostBody {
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

function readHashtags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((t): t is string => typeof t === "string");
}

/**
 * GET /api/studio/post?postId=...
 * Load a generated post for editing in AI Studio (e.g. from approval email link).
 */
export async function GET(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const postId = new URL(req.url).searchParams.get("postId")?.trim();
  if (!postId) {
    return NextResponse.json({ error: "postId is required." }, { status: 400 });
  }

  const post = await db.generatedPost.findFirst({
    where: { id: postId, userId: session.user.id },
    include: {
      account: { select: { platform: true } },
    },
  });

  if (!post) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  return NextResponse.json({
    postId: post.id,
    platform:
      post.account.platform === "LINKEDIN" ? "linkedin" : "instagram",
    status: post.status,
    imageUrl: post.imageUrl,
    imageProvider: post.imageProvider,
    caption: post.caption ?? "",
    hashtags: readHashtags(post.hashtags),
    cta: post.cta ?? "",
    generatedPrompt: post.imagePrompt,
  });
}

/**
 * PATCH /api/studio/post
 * Save user-edited caption / hashtags / CTA (keeps status as DRAFT).
 */
export async function PATCH(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as PostBody;
  const postId = body.postId?.trim();
  if (!postId) {
    return NextResponse.json({ error: "postId is required." }, { status: 400 });
  }

  const existing = await db.generatedPost.findFirst({
    where: { id: postId, userId: session.user.id },
    select: { id: true, status: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  const post = await db.generatedPost.update({
    where: { id: postId },
    data: {
      caption: body.caption ?? undefined,
      hashtags: body.hashtags ? normalizeHashtags(body.hashtags) : undefined,
      cta: body.cta ?? undefined,
      status: existing.status === "UPLOADED" ? "UPLOADED" : "DRAFT",
    },
  });

  return NextResponse.json({
    success: true,
    postId: post.id,
    status: post.status,
  });
}
