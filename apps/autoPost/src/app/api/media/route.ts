import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { GetObjectCommand, NoSuchKey } from "@aws-sdk/client-s3";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { bucketName, s3Client } from "@/lib/s3";

export const runtime = "nodejs";

/** Key prefixes whose second path segment is the owning user's id. */
const USER_PREFIXES = new Set([
  "generated-posts",
  "product-posts",
  "brand-logos",
  "post-images",
]);

async function canRead(userId: string, key: string): Promise<boolean> {
  if (key.includes("..") || key.startsWith("/")) return false;
  const [prefix, owner] = key.split("/");
  if (!owner) return false;
  if (USER_PREFIXES.has(prefix)) return owner === userId;
  if (prefix === "feed-grids") {
    // feed-grids/{accountId}/...: the account must belong to this user.
    const account = await db.connectedAccount.findFirst({
      where: { id: owner, userId },
      select: { id: true },
    });
    return !!account;
  }
  return false;
}

/**
 * GET /api/media?key=<S3 object key>
 *
 * Streams one of the signed-in user's S3 images through this server, so the
 * app still shows images on networks that block amazonaws.com. Stored URLs
 * stay public S3 URLs; Instagram publishing uses those directly.
 */
export async function GET(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const key = new URL(req.url).searchParams.get("key")?.trim();
  if (!key || !(await canRead(session.user.id, key))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const obj = await s3Client().send(new GetObjectCommand({ Bucket: bucketName(), Key: key }));
    if (!obj.Body) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const resHeaders = new Headers({
      "Content-Type": obj.ContentType ?? "application/octet-stream",
      // Keys contain a random UUID and are never overwritten.
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      // Block scripts in SVGs (logos) opened directly from our origin.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    });
    if (obj.ContentLength != null) {
      resHeaders.set("Content-Length", String(obj.ContentLength));
    }
    return new Response(obj.Body.transformToWebStream(), { headers: resHeaders });
  } catch (err) {
    if (err instanceof NoSuchKey) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    console.error("[media] S3 read failed:", (err as Error).message);
    return NextResponse.json({ error: "Could not load image" }, { status: 502 });
  }
}
