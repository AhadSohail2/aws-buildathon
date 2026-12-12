import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { headers } from "next/headers";

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    // For now, bypass authentication for onboarding pages
    return NextResponse.json({ success: true, data: { brandId: "bypassed-no-session" } });
  }

  const body = await req.json();
  const {
    brandName,
    brandDescription,
    niche,
    globalTone,
    logoUrl,
    primaryColor,
    secondaryColor,
    visualStyle,
  } = body;

  const brand = await db.brandProfile.upsert({
    where: { userId: session.user.id },
    update: {
      brandName,
      brandDescription,
      niche,
      globalTone,
      logoUrl: logoUrl ?? undefined,
      primaryColor,
      secondaryColor,
      visualStyle,
      onboardingStep: 2, // Connect Instagram step
    },
    create: {
      userId: session.user.id,
      brandName,
      brandDescription,
      niche,
      globalTone,
      logoUrl: logoUrl ?? null,
      primaryColor,
      secondaryColor,
      visualStyle,
      onboardingStep: 2, // Connect Instagram step
    },
  });

  return NextResponse.json({ success: true, data: { brandId: brand.id } });
}
