import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { headers } from "next/headers";
import type { BrandColor } from "@/lib/instagram/types";

/**
 * GET /api/user/brand-profile
 * Returns the user's brand profile, connected Instagram account, and
 * the analysis results for that account (used by the Review step).
 */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ profile: null, account: null, analysis: null });
  }

  const [profile, account] = await Promise.all([
    db.brandProfile.findUnique({
      where: { userId: session.user.id },
    }),
    db.connectedAccount.findFirst({
      where: {
        userId: session.user.id,
        platform: "INSTAGRAM",
        isConnected: true,
      },
      select: {
        id: true,
        platformUserId: true,
        username: true,
        displayName: true,
        profileImage: true,
        brandAnalysis: true,
      },
    }),
  ]);

  if (!profile) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({
    profile,
    account: account
      ? {
          id: account.id,
          platformUserId: account.platformUserId,
          username: account.username,
          displayName: account.displayName,
          profileImage: account.profileImage,
        }
      : null,
    analysis: account?.brandAnalysis ?? null,
  });
}

interface PatchBody {
  // Global brand profile fields.
  brandName?: string;
  niche?: string;
  globalTone?: string;
  brandDescription?: string;
  visualStyle?: string;
  aiSummary?: string;
  brandColors?: BrandColor[];
  // Per-platform (Instagram) analysis fields.
  audienceType?: string;
  postingFrequency?: string;
  captionStyle?: string;
  ctaStyle?: string;
  contentPillars?: string[];
  commonHashtags?: string[];
}

function buildColorPalette(brandColors?: BrandColor[]): string[] {
  if (!brandColors?.length) return [];
  return brandColors.map((c) => c.hex).filter(Boolean);
}

/**
 * PATCH /api/user/brand-profile
 * Saves edits made on the Brand Intelligence page back to the user's
 * BrandProfile and the connected Instagram account's AccountBrandAnalysis.
 */
export async function PATCH(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as PatchBody;
  const {
    brandName,
    niche,
    globalTone,
    brandDescription,
    visualStyle,
    aiSummary,
    brandColors,
    audienceType,
    postingFrequency,
    captionStyle,
    ctaStyle,
    contentPillars,
    commonHashtags,
  } = body;

  const colorPalette = buildColorPalette(brandColors);

  await db.brandProfile.update({
    where: { userId: session.user.id },
    data: {
      brandName: brandName ?? undefined,
      niche: niche ?? undefined,
      globalTone: globalTone ?? undefined,
      brandDescription: brandDescription ?? undefined,
      visualStyle: visualStyle ?? undefined,
      aiSummary: aiSummary ?? undefined,
      primaryColor: brandColors ? (brandColors[0]?.hex ?? null) : undefined,
      secondaryColor: brandColors ? (brandColors[1]?.hex ?? null) : undefined,
      contentStyles: contentPillars ?? undefined,
    },
  });

  const account = await db.connectedAccount.findFirst({
    where: {
      userId: session.user.id,
      platform: "INSTAGRAM",
      isConnected: true,
    },
    select: { id: true },
  });

  if (account) {
    const analysisData = {
      audienceType: audienceType ?? undefined,
      postingFrequency: postingFrequency ?? undefined,
      captionStyle: captionStyle ?? undefined,
      ctaStyle: ctaStyle ?? undefined,
      visualStyle: visualStyle ?? undefined,
      analysisSummary: aiSummary ?? undefined,
      contentPillars: contentPillars ?? undefined,
      commonHashtags: commonHashtags ?? undefined,
      brandColors: brandColors ?? undefined,
      colorPalette: brandColors ? colorPalette : undefined,
    };

    await db.accountBrandAnalysis.upsert({
      where: { accountId: account.id },
      update: analysisData,
      create: { accountId: account.id, ...analysisData },
    });
  }

  return NextResponse.json({ success: true });
}
