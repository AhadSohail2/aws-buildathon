import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Platform } from "@prisma/client";
import { generatePost, PostGenerationError } from "@/lib/ai/generate-post";

interface GenerateBody {
  platform?: string;
  topic?: string;
  imageDirection?: string;
}

const PLATFORM_MAP: Record<string, Platform> = {
  instagram: "INSTAGRAM",
  linkedin: "LINKEDIN",
};

/**
 * POST /api/studio/generate
 * Manual AI Studio entry point — calls the shared generatePost() pipeline.
 */
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as GenerateBody;
  const topic = body.topic?.trim();
  if (!topic) {
    return NextResponse.json({ error: "Topic is required." }, { status: 400 });
  }

  const platformKey = (body.platform ?? "instagram").toLowerCase();
  const platform = PLATFORM_MAP[platformKey];
  if (!platform) {
    return NextResponse.json({ error: "Invalid platform." }, { status: 400 });
  }

  const account = await db.connectedAccount.findFirst({
    where: {
      userId: session.user.id,
      platform,
      isConnected: true,
    },
    select: { id: true },
  });

  if (!account) {
    return NextResponse.json(
      {
        brandProfileMissing: true,
        message:
          platform === "INSTAGRAM"
            ? "Connect Instagram to enable on-brand image generation."
            : `Connect ${platformKey} to generate posts for this platform.`,
      },
      { status: 400 }
    );
  }

  const brandProfile = await db.brandProfile.findUnique({
    where: { userId: session.user.id },
  });
  if (!brandProfile) {
    return NextResponse.json(
      {
        brandProfileMissing: true,
        message: "Complete onboarding to set up your brand profile first.",
      },
      { status: 400 }
    );
  }

  try {
    const result = await generatePost({
      userId: session.user.id,
      accountId: account.id,
      generationReason: "MANUAL_GENERATION",
      topic,
      instructions: body.imageDirection?.trim() || undefined,
    });

    return NextResponse.json({
      postId: result.post.id,
      imageUrl: result.imageUrl,
      imageProvider: result.post.imageProvider,
      caption: result.captionResult.caption,
      hashtags: result.captionResult.hashtags,
      cta: result.captionResult.cta,
      generatedPrompt: result.imagePrompt,
      brandTier: result.brandTier,
      warning: result.warning,
      ...(result.brandTier === 3
        ? {
            brandProfileMissing: true,
            message:
              "Connect Instagram to enable on-brand image generation.",
          }
        : {}),
    });
  } catch (err) {
    const genErr = err as PostGenerationError;
    console.error("[studio/generate]", genErr.message);
    return NextResponse.json(
      {
        error: genErr.message,
        postId: genErr.postId ?? undefined,
      },
      { status: 500 }
    );
  }
}
