import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { getLogoUploadUrl, getS3Url } from "@/lib/s3";

const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { contentType, size } = body as { contentType: string; size: number };

  if (!ALLOWED_TYPES.includes(contentType)) {
    return NextResponse.json(
      { error: "Only PNG, JPG, and WEBP images are accepted." },
      { status: 400 }
    );
  }

  if (size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Logo must be smaller than 5 MB." },
      { status: 400 }
    );
  }

  const ext = contentType.split("/")[1].replace("jpeg", "jpg");
  const key = `brand-logos/${session.user.id}/${crypto.randomUUID()}.${ext}`;
  const uploadUrl = await getLogoUploadUrl(key, contentType);
  const publicUrl = getS3Url(key);

  return NextResponse.json({ uploadUrl, publicUrl, key });
}
