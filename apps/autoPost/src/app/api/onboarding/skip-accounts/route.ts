import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { headers } from "next/headers";

// POST /api/onboarding/skip-accounts
// User skips account connection — advance to step 6 (schedule)
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ success: true });
  }

  await db.brandProfile.update({
    where: { userId: session.user.id },
    data: { onboardingStep: 6 },
  });

  return NextResponse.json({ success: true });
}
