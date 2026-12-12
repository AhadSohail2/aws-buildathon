import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

interface NotificationsBody {
  approvalRequests?: boolean;
  uploadSuccesses?: boolean;
  uploadFailures?: boolean;
  accountIssues?: boolean;
}

/**
 * PATCH /api/user/notifications
 * Upsert email notification preferences for the signed-in user.
 */
export async function PATCH(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as NotificationsBody;
  const fields = [
    "approvalRequests",
    "uploadSuccesses",
    "uploadFailures",
    "accountIssues",
  ] as const;

  const data: Partial<Record<(typeof fields)[number], boolean>> = {};
  for (const key of fields) {
    if (typeof body[key] === "boolean") {
      data[key] = body[key];
    }
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json(
      { error: "At least one notification preference is required." },
      { status: 400 }
    );
  }

  const notifications = await db.notificationPreference.upsert({
    where: { userId: session.user.id },
    update: data,
    create: {
      userId: session.user.id,
      approvalRequests: body.approvalRequests ?? true,
      uploadSuccesses: body.uploadSuccesses ?? true,
      uploadFailures: body.uploadFailures ?? true,
      accountIssues: body.accountIssues ?? true,
    },
    select: {
      approvalRequests: true,
      uploadSuccesses: true,
      uploadFailures: true,
      accountIssues: true,
    },
  });

  return NextResponse.json({ notifications });
}
