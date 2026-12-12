import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { headers } from "next/headers";

// POST /api/onboarding/complete
// Marks onboarding as finalized — sets isFinalized = true, onboardingStep = 7
export async function POST() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Brand details (step 1) must be saved before onboarding can finish.
  const brand = await db.brandProfile.findUnique({
    where: { userId: session.user.id },
    select: { id: true },
  });
  if (!brand) {
    return NextResponse.json(
      { error: "Save your brand details first." },
      { status: 400 }
    );
  }

  await db.brandProfile.update({
    where: { userId: session.user.id },
    data: {
      isFinalized: true,
      onboardingStep: 7,
    },
  });

  return NextResponse.json({ success: true });
}
