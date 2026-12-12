import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { headers } from "next/headers";

// POST /api/onboarding/style
// Saves manual style setup (Step 3B — new creator flow) and advances to step 4
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ success: true });
  }

  const { visualStyle, primaryColor, secondaryColor, contentStyles } = await req.json();

  await db.brandProfile.update({
    where: { userId: session.user.id },
    data: {
      visualStyle,
      primaryColor,
      secondaryColor,
      contentStyles: contentStyles ?? [],
      onboardingStep: 4,
    },
  });

  return NextResponse.json({ success: true });
}
