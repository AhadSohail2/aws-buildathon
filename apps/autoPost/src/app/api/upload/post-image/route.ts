import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getLogoUploadUrl, getS3Url } from "@/lib/s3";

const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * POST /api/upload/post-image
 * Returns a presigned S3 PUT URL for a manual post image upload.
 */
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const { contentType, size } = body as { contentType: string; size: number };

  if (!ALLOWED_TYPES.includes(contentType)) {
    return NextResponse.json(
      { error: "Only PNG, JPG, and WEBP images are accepted." },
      { status: 400 }
    );
  }

  if (!size || size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Image must be smaller than 10 MB." },
      { status: 400 }
    );
  }

  const ext = contentType.split("/")[1].replace("jpeg", "jpg");
  const key = `post-images/${session.user.id}/${crypto.randomUUID()}.${ext}`;
  const uploadUrl = await getLogoUploadUrl(key, contentType);
  const publicUrl = getS3Url(key);

  return NextResponse.json({ uploadUrl, publicUrl, key });
}
