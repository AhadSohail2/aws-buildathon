import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { createProductPostById, ProductPostError } from "@/lib/products/create-post";

/** sharp + satori need the Node runtime; caption + render + upload takes a few seconds. */
export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/products/{id}/post
 * Builds a branded Instagram post from the product listing (store photo +
 * template + Gemini caption), uploads it to S3 and saves it as a DRAFT.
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
  try {
    const post = await createProductPostById(session.user.id, id);
    return NextResponse.json({
      postId: post.id,
      status: post.status.toLowerCase(),
      imageUrl: post.imageUrl,
      caption: post.caption,
      hashtags: post.hashtags,
    });
  } catch (err) {
    if (err instanceof ProductPostError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[Product post failed]", err);
    return NextResponse.json(
      { error: `Could not create the post: ${(err as Error).message}` },
      { status: 500 }
    );
  }
}
