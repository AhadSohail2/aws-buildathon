import { NextResponse } from "next/server";
import { hasInternalSecret } from "@/lib/internal";
import {
  draftProductPost,
  parseProductPayload,
  serializeGeneratedPost,
} from "@/lib/internal/instagram-ops";
import { ProductPostError } from "@/lib/products/create-post";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/internal/instagram/draft
 * Body: { userId, product: { id, name, price, imageUrl, ... } }
 * Auth: x-internal-secret
 *
 * Creates a DRAFT GeneratedPost from an explicit product payload (this store's
 * catalogue). Does not publish.
 */
export async function POST(req: Request) {
  if (!hasInternalSecret(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as {
    userId?: unknown;
    product?: unknown;
  } | null;
  const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
  const product = parseProductPayload(body?.product);
  if (!userId) {
    return NextResponse.json({ error: "userId is required" }, { status: 400 });
  }
  if (!product) {
    return NextResponse.json(
      {
        error:
          "product is required (id, name, price in rupees, absolute imageUrl)",
      },
      { status: 400 },
    );
  }

  try {
    const post = await draftProductPost(userId, product);
    return NextResponse.json({
      ok: true,
      ...serializeGeneratedPost(post),
    });
  } catch (err) {
    if (err instanceof ProductPostError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    console.error("[internal/instagram/draft]", err);
    return NextResponse.json(
      { ok: false, error: (err as Error).message || "Draft failed" },
      { status: 500 },
    );
  }
}
