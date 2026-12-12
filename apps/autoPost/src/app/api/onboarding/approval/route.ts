import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { headers } from "next/headers";

type ApprovalMode = "AUTO_UPLOAD" | "NOTIFY_AND_WAIT" | "DRAFT_ONLY";

interface ApprovalAccountInput {
  accountId: string;
  approvalMode: ApprovalMode;
  waitDurationMinutes?: number | null;
  notificationEmail?: string | null;
}

interface ApprovalBody {
  accounts?: ApprovalAccountInput[];
}

const VALID_MODES: ApprovalMode[] = ["AUTO_UPLOAD", "NOTIFY_AND_WAIT", "DRAFT_ONLY"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_WAIT = 60; // 1 hour
const MAX_WAIT = 720; // 12 hours
const DEFAULT_WAIT = 120; // 2 hours

function clampWait(value: number | null | undefined): number {
  if (typeof value !== "number" || Number.isNaN(value)) return DEFAULT_WAIT;
  return Math.min(MAX_WAIT, Math.max(MIN_WAIT, Math.round(value)));
}

// POST /api/onboarding/approval
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ success: true });
  }

  const body = (await req.json().catch(() => ({}))) as ApprovalBody;
  const accountsInput = Array.isArray(body.accounts) ? body.accounts : [];

  // Validate ownership up front.
  const accountIds = accountsInput.map((a) => a.accountId);
  if (accountIds.length > 0) {
    const owned = await db.connectedAccount.findMany({
      where: { id: { in: accountIds }, userId: session.user.id },
      select: { id: true },
    });
    const ownedIds = new Set(owned.map((a) => a.id));
    const unauthorized = accountIds.find((id) => !ownedIds.has(id));
    if (unauthorized) {
      return NextResponse.json(
        { error: "One or more accounts do not belong to you." },
        { status: 403 }
      );
    }
  }

  // Validate each payload.
  for (const acc of accountsInput) {
    if (!VALID_MODES.includes(acc.approvalMode)) {
      return NextResponse.json(
        { error: "Invalid approval mode." },
        { status: 400 }
      );
    }
    if (acc.approvalMode !== "DRAFT_ONLY") {
      if (!acc.notificationEmail || !EMAIL_RE.test(acc.notificationEmail)) {
        return NextResponse.json(
          { error: "A valid notification email is required for this mode." },
          { status: 400 }
        );
      }
    }
  }

  // Upsert one settings row per account.
  for (const acc of accountsInput) {
    const isDraftOnly = acc.approvalMode === "DRAFT_ONLY";
    const isNotifyAndWait = acc.approvalMode === "NOTIFY_AND_WAIT";

    const data = {
      approvalMode: acc.approvalMode,
      autoGenerateEnabled: true,
      waitDurationMinutes: isNotifyAndWait ? clampWait(acc.waitDurationMinutes) : null,
      notificationEmail: isDraftOnly ? null : acc.notificationEmail ?? null,
    };

    await db.accountSetting.upsert({
      where: { accountId: acc.accountId },
      update: data,
      create: { accountId: acc.accountId, ...data },
    });
  }

  // Final onboarding step — finalize.
  await db.brandProfile.update({
    where: { userId: session.user.id },
    data: { onboardingStep: 7, isFinalized: true },
  });

  return NextResponse.json({ success: true });
}
