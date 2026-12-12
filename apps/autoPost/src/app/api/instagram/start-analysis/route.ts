import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { headers } from "next/headers";
import { randomUUID } from "crypto";
import { runInstagramAnalysisJob } from "@/lib/jobs/instagram-analysis";

/** sharp + image downloads require the Node runtime (not Edge). */
export const runtime = "nodejs";

/** Analysis (fetch, grid, vision) can take 20–40s; allow up to 60s on serverless. */
export const maxDuration = 60;

/**
 * POST /api/instagram/start-analysis
 * Runs the Instagram post-fetching and AI brand analysis job to completion.
 * Called automatically once the user lands on step 3 (Analyzing).
 *
 * The job is awaited inside this request so it is not killed when the
 * serverless function would otherwise return early.
 */
export async function POST() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Find connected Instagram account
  const account = await db.connectedAccount.findFirst({
    where: { userId: session.user.id, platform: "INSTAGRAM", isConnected: true },
  });

  if (!account || !account.accessToken || !account.platformUserId) {
    return NextResponse.json(
      { error: "No connected Instagram account found." },
      { status: 400 }
    );
  }

  const jobId = randomUUID();

  // Persist job record in DB before kicking off background work
  await db.analysisJob.create({
    data: {
      id: jobId,
      userId: session.user.id,
      status: "pending",
    },
  });

  // Await so the full pipeline finishes before the serverless instance shuts down.
  await runInstagramAnalysisJob(jobId, account.id);

  return NextResponse.json({ jobId });
}
