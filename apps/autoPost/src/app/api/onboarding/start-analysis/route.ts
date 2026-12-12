import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { randomUUID } from "crypto";
import { runAnalysisJob } from "@/lib/jobs/analysis";
import { headers } from "next/headers";

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ jobId: "fake-job-id" });
  }

  const { linkedinUrl } = await req.json();
  const jobId = randomUUID();
  
  // Kick off background job (do not await so we return the jobId immediately)
  // In Next.js app router on Vercel, background work after response might be killed.
  // For local dev/custom servers, it works fine. Next.js 15 'after()' would be better here for Vercel.
  runAnalysisJob(jobId, session.user.id, linkedinUrl).catch(console.error);
  
  return NextResponse.json({ jobId });
}
