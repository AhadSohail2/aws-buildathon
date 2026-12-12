import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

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

const VALID_MODES: ApprovalMode[] = [
  "AUTO_UPLOAD",
  "NOTIFY_AND_WAIT",
  "DRAFT_ONLY",
];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_WAIT = 60;
const MAX_WAIT = 720;
const DEFAULT_WAIT = 120;

function clampWait(value: number | null | undefined): number {
  if (typeof value !== "number" || Number.isNaN(value)) return DEFAULT_WAIT;
  return Math.min(MAX_WAIT, Math.max(MIN_WAIT, Math.round(value)));
}

/**
 * PUT /api/settings/approval
 * Update per-account approval settings from Settings (no onboarding side-effects).
 */
export async function PUT(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as ApprovalBody;
  const accountsInput = Array.isArray(body.accounts) ? body.accounts : [];

  if (accountsInput.length === 0) {
    return NextResponse.json(
      { error: "At least one account is required." },
      { status: 400 }
    );
  }

  const accountIds = accountsInput.map((a) => a.accountId);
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

  for (const acc of accountsInput) {
    const isDraftOnly = acc.approvalMode === "DRAFT_ONLY";
    const isNotifyAndWait = acc.approvalMode === "NOTIFY_AND_WAIT";

    const data = {
      approvalMode: acc.approvalMode,
      autoGenerateEnabled: true,
      waitDurationMinutes: isNotifyAndWait
        ? clampWait(acc.waitDurationMinutes)
        : null,
      notificationEmail: isDraftOnly ? null : (acc.notificationEmail ?? null),
    };

    await db.accountSetting.upsert({
      where: { accountId: acc.accountId },
      update: data,
      create: { accountId: acc.accountId, ...data },
    });
  }

  return NextResponse.json({ success: true });
}
