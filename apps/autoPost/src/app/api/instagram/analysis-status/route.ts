import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { NextRequest } from "next/server";

/**
 * GET /api/instagram/analysis-status?jobId=<uuid>
 * Returns the current status of an Instagram analysis job.
 * Reads from the database so it works across serverless function instances.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const jobId = searchParams.get("jobId");

  if (!jobId) {
    return NextResponse.json({ error: "Missing jobId" }, { status: 400 });
  }

  const job = await db.analysisJob.findUnique({ where: { id: jobId } });

  if (!job) {
    return NextResponse.json(
      { status: "not_found", error: "Job not found or expired." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    status: job.status,
    error: job.error,
  });
}
