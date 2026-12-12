import { randomUUID } from "crypto";
import { format } from "date-fns";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { editImage } from "@/lib/ai/call";
import { getPlatformConstraints } from "@/lib/ai/platform-constraints";

interface EditImageBody {
  postId?: string;
  prompt?: string;
}

/**
 * POST /api/studio/edit-image
 * Edit the current post image with gpt-image from a natural-language tweak.
 */
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as EditImageBody;
  const postId = body.postId?.trim();
  const prompt = body.prompt?.trim();

  if (!postId) {
    return NextResponse.json({ error: "postId is required." }, { status: 400 });
  }
  if (!prompt) {
    return NextResponse.json({ error: "Edit prompt is required." }, { status: 400 });
  }

  const post = await db.generatedPost.findFirst({
    where: { id: postId, userId: session.user.id },
    include: { account: { select: { platform: true } } },
  });

  if (!post) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }
  if (!post.imageUrl) {
    return NextResponse.json(
      { error: "Post has no image to edit." },
      { status: 400 }
    );
  }

  let imageBuffer: Buffer;
  try {
    const res = await fetch(post.imageUrl);
    if (!res.ok) {
      throw new Error(`Failed to fetch image (${res.status}).`);
    }
    imageBuffer = Buffer.from(await res.arrayBuffer());
  } catch (e) {
    return NextResponse.json(
      { error: `Could not load the current image: ${(e as Error).message}` },
      { status: 500 }
    );
  }

  const constraints = getPlatformConstraints(post.account.platform);
  const key = `generated-posts/${session.user.id}/${post.accountId}/${format(new Date(), "yyyy-MM-dd")}-edit-${randomUUID()}.jpg`;

  try {
    const edited = await editImage(
      {
        prompt,
        image: imageBuffer,
        imageContentType: "image/jpeg",
        storageKey: key,
        resizeTo: constraints.outputDimensions,
      },
      { userId: session.user.id, postId }
    );

    await db.generatedPost.update({
      where: { id: postId },
      data: {
        imageUrl: edited.imageUrl,
        imageProvider: edited.provider,
      },
    });

    return NextResponse.json({ imageUrl: edited.imageUrl, postId });
  } catch (e) {
    console.error("[studio/edit-image]", (e as Error).message);
    return NextResponse.json(
      { error: `Image edit failed: ${(e as Error).message}` },
      { status: 500 }
    );
  }
}
