import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { headers } from "next/headers";

// POST /api/onboarding/presence
// Sets onboardingBranch and advances to step 3
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ success: true });
  }

  const { branch } = await req.json() as { branch: "existing" | "new" };

  if (!["existing", "new"].includes(branch)) {
    return NextResponse.json({ error: "Invalid branch value" }, { status: 400 });
  }

  await db.brandProfile.update({
    where: { userId: session.user.id },
    data: {
      onboardingBranch: branch,
      onboardingStep: 3,
      // If starting fresh — skip AI analysis
      ...(branch === "new" ? {} : {}),
    },
  });

  return NextResponse.json({ success: true, branch });
}
