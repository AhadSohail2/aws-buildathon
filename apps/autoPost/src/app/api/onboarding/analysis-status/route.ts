import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { jobsStore } from "@/lib/jobs/analysis";
import { headers } from "next/headers";

export async function GET(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ status: "complete" });
  }

  const { searchParams } = new URL(req.url);
  const jobId = searchParams.get("jobId");

  if (!jobId) {
    return NextResponse.json({ error: "Missing jobId" }, { status: 400 });
  }

  const job = jobsStore.get(jobId);

  if (!job) {
    // If not found, could be expired or invalid. We'll return pending so the frontend keeps trying,
    // or we can return failed. Let's return failed so it doesn't spin forever if lost.
    return NextResponse.json({ status: "failed", error: "Job not found" });
  }

  return NextResponse.json(job);
}
