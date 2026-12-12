import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

interface ManualPostBody {
  accountId?: string;
  imageUrl?: string;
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
 * POST /api/posts/manual
 * Create a manually uploaded post saved as DRAFT.
 */
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as ManualPostBody;
  const accountId = body.accountId?.trim();
  const imageUrl = body.imageUrl?.trim();

  if (!accountId) {
    return NextResponse.json({ error: "accountId is required." }, { status: 400 });
  }
  if (!imageUrl) {
    return NextResponse.json({ error: "imageUrl is required." }, { status: 400 });
  }

  const account = await db.connectedAccount.findFirst({
    where: {
      id: accountId,
      userId: session.user.id,
      isConnected: true,
    },
    select: { id: true, platform: true },
  });

  if (!account) {
    return NextResponse.json(
      { error: "Connected account not found." },
      { status: 404 }
    );
  }

  const hashtags = normalizeHashtags(body.hashtags);
  const caption = body.caption?.trim() ?? "";
  const cta = body.cta?.trim() ?? "";

  const post = await db.generatedPost.create({
    data: {
      userId: session.user.id,
      accountId: account.id,
      status: "DRAFT",
      generationReason: "MANUAL_GENERATION",
      source: "MANUAL",
      caption,
      hashtags,
      cta,
      imageUrl,
      media: {
        create: {
          url: imageUrl,
          mimeType: "image/jpeg",
          provider: "s3",
        },
      },
    },
    include: {
      account: { select: { platform: true } },
    },
  });

  return NextResponse.json({
    success: true,
    postId: post.id,
    status: post.status.toLowerCase(),
    platform: post.account.platform.toLowerCase(),
    imageUrl: post.imageUrl,
    caption: post.caption,
    hashtags,
    cta: post.cta,
  });
}
