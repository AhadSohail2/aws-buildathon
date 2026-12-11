import { prisma } from "@crackastore/db";
import { connection } from "next/server";

/** Uptime check: 200 when the app can reach Postgres, 503 otherwise. */
export async function GET() {
  await connection();
  const started = Date.now();
  try {
    await prisma().$queryRaw`SELECT 1`;
    return Response.json({ ok: true, db: "up", ms: Date.now() - started }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false, db: "down" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
