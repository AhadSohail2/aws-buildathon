import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { headers } from "next/headers";
import type { BrandColor } from "@/lib/instagram/types";

interface ReviewBody {
  aiSummary?: string;
  visualStyle?: string;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  colorConfidence?: string;
  brandColors?: BrandColor[];
  colorAnalysisNote?: string;
  designElements?: string[];
  contentStyles?: string[];
  inferredTone?: string;
  audienceType?: string;
  captionStyle?: string;
  ctaStyle?: string;
  postingFrequency?: string;
  commonHashtags?: string[];
}

function buildColorPalette(
  primaryColor?: string | null,
  secondaryColor?: string | null,
  brandColors?: BrandColor[]
): string[] {
  if (brandColors && brandColors.length > 0) {
    return brandColors.map((c) => c.hex).filter(Boolean);
  }
  const palette: string[] = [];
  if (primaryColor) palette.push(primaryColor);
  if (secondaryColor) palette.push(secondaryColor);
  return palette;
}

/**
 * POST /api/onboarding/review
 * Saves the user's review edits to BrandProfile and the connected
 * Instagram account's AccountBrandAnalysis, then advances to the
 * posting-schedule step (onboardingStep = 5). Onboarding is finalized
 * later, after the approval step.
 */
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ success: true });
  }

  const body = (await req.json()) as ReviewBody;
  const {
    aiSummary,
    visualStyle,
    primaryColor,
    secondaryColor,
    colorConfidence,
    brandColors,
    colorAnalysisNote,
    designElements,
    contentStyles,
    inferredTone,
    audienceType,
    captionStyle,
    ctaStyle,
    postingFrequency,
    commonHashtags,
  } = body;

  const colorPalette = buildColorPalette(
    primaryColor,
    secondaryColor,
    brandColors
  );

  await db.brandProfile.update({
    where: { userId: session.user.id },
    data: {
      visualStyle: visualStyle ?? undefined,
      primaryColor: primaryColor ?? null,
      secondaryColor: secondaryColor ?? null,
      colorConfidence: colorConfidence ?? undefined,
      aiSummary: aiSummary ?? undefined,
      contentStyles: contentStyles ?? [],
      onboardingStep: 5,
    },
  });

  const account = await db.connectedAccount.findFirst({
    where: {
      userId: session.user.id,
      platform: "INSTAGRAM",
      isConnected: true,
    },
  });

  if (account) {
    const analysisData = {
      inferredTone: inferredTone ?? null,
      audienceType: audienceType ?? null,
      visualStyle: visualStyle ?? null,
      captionStyle: captionStyle ?? null,
      ctaStyle: ctaStyle ?? null,
      postingFrequency: postingFrequency ?? null,
      contentPillars: contentStyles ?? [],
      commonHashtags: commonHashtags ?? [],
      colorPalette,
      brandColors: brandColors ?? [],
      colorConfidence: colorConfidence ?? null,
      colorAnalysisNote: colorAnalysisNote ?? null,
      designElements: designElements ?? [],
      analysisSummary: aiSummary ?? null,
    };

    await db.accountBrandAnalysis.upsert({
      where: { accountId: account.id },
      update: analysisData,
      create: { accountId: account.id, ...analysisData },
    });
  }

  return NextResponse.json({ success: true });
}
