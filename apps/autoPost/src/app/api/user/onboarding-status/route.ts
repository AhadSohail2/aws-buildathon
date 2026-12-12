import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { headers } from "next/headers";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) {
    return NextResponse.json({ completed: false, step: 1 });
  }

  try {
    const brandProfile = await db.brandProfile.findUnique({
      where: { userId: session.user.id },
    });

    if (!brandProfile) {
      return NextResponse.json({ completed: false, step: 1 });
    }

    return NextResponse.json({
      completed: brandProfile.isFinalized,
      step: brandProfile.onboardingStep,
      branch: brandProfile.onboardingBranch,
    });
  } catch {
    return NextResponse.json({ completed: false, step: 1 });
  }
}
