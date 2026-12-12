import {
  ChatParticipantRole,
  prisma,
  withTenant,
  type Prisma,
} from "@crackastore/db";
import {
  sendImageMessage,
  sendTextMessage,
  toWhatsAppNumber,
} from "@crackastore/gateway";
import { db } from "@/lib/db";

/** Same window as packages/mcp AgentPendingAction TTL. */
const PENDING_TTL_MS = 10 * 60 * 1000;

function readHashtags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((t): t is string => typeof t === "string" && t.trim().length > 0);
}

function composeCaption(caption: string | null | undefined, hashtags: unknown): string {
  const body = (caption ?? "").trim();
  const tags = readHashtags(hashtags)
    .map((t) => (t.startsWith("#") ? t : `#${t}`))
    .join(" ");
  return [body, tags].filter(Boolean).join("\n\n");
}

export type NotifyDraftInput = {
  userId: string;
  postId: string;
  imageUrl: string;
  caption?: string | null;
  hashtags?: unknown;
  title?: string | null;
};

export type NotifyDraftResult = {
  sent: boolean;
  pendingArmed: boolean;
  reason?: string;
};

/** True when this Social Sync user owns a store with a WhatsApp admin phone. */
export async function ownerHasWhatsAppAdmin(userId: string): Promise<boolean> {
  const membership = await prisma().membership.findFirst({
    where: { userId, role: "owner" },
    orderBy: { createdAt: "asc" },
    select: { tenantId: true },
  });
  if (!membership) return false;

  const instance = await withTenant(membership.tenantId, (tx) =>
    tx.whatsAppInstance.findUnique({
      where: { tenantId: membership.tenantId },
      select: { adminPhone: true },
    }),
  );
  return !!instance?.adminPhone?.trim();
}

/**
 * Send a generated Instagram draft to the store owner's WhatsApp admin for YES
 * approval. Marks the post PENDING_APPROVAL. Does not call Graph publish.
 *
 * If another admin write confirmation is already pending, still sends the image
 * but does not replace that pending action.
 */
export async function notifyAdminInstagramDraft(
  input: NotifyDraftInput,
): Promise<NotifyDraftResult> {
  const membership = await prisma().membership.findFirst({
    where: { userId: input.userId, role: "owner" },
    orderBy: { createdAt: "asc" },
    select: { tenantId: true },
  });
  if (!membership) {
    return { sent: false, pendingArmed: false, reason: "no_store" };
  }

  const tenantId = membership.tenantId;
  const instance = await withTenant(tenantId, (tx) =>
    tx.whatsAppInstance.findUnique({
      where: { tenantId },
      select: { id: true, adminPhone: true },
    }),
  );
  if (!instance?.adminPhone?.trim()) {
    return { sent: false, pendingArmed: false, reason: "no_whatsapp" };
  }

  const adminDigits = toWhatsAppNumber(instance.adminPhone);
  const existingSession = await withTenant(tenantId, (tx) =>
    tx.chatSession.findFirst({
      where: {
        instanceId: instance.id,
        OR: [{ phone: adminDigits }, { participantRole: ChatParticipantRole.admin }],
      },
      orderBy: { lastMessageAt: "desc" },
      select: { id: true },
    }),
  );

  let hasBlockingPending = false;
  if (existingSession) {
    const pending = await withTenant(tenantId, (tx) =>
      tx.agentPendingAction.findUnique({
        where: { sessionId: existingSession.id },
        select: { expiresAt: true },
      }),
    );
    hasBlockingPending = !!(pending && pending.expiresAt.getTime() > Date.now());
  }

  const label = input.title?.trim() || "your product";
  const captionBody = composeCaption(input.caption, input.hashtags);
  const caption = hasBlockingPending
    ? [
        `Draft ready for ${label}.`,
        captionBody,
        "Ask me to publish it after you finish the current confirmation.",
      ]
        .filter(Boolean)
        .join("\n\n")
    : [
        `Instagram draft: ${label}`,
        captionBody,
        "Reply YES to publish, or NO to reject.",
      ]
        .filter(Boolean)
        .join("\n\n");

  try {
    await db.generatedPost.update({
      where: { id: input.postId },
      data: { status: "PENDING_APPROVAL" },
    });
  } catch (e) {
    console.error(
      "[notify-draft] failed to mark PENDING_APPROVAL:",
      (e as Error).message,
    );
  }

  try {
    await sendImageMessage({
      tenantId,
      to: instance.adminPhone,
      imageUrl: input.imageUrl,
      caption,
    });
  } catch (e) {
    console.error("[notify-draft] WhatsApp image send failed:", (e as Error).message);
    try {
      await sendTextMessage({
        tenantId,
        to: instance.adminPhone,
        text: `${caption}\n\n(The photo could not be delivered.)`,
      });
    } catch (textErr) {
      console.error("[notify-draft] WhatsApp text fallback failed:", (textErr as Error).message);
      return { sent: false, pendingArmed: false, reason: "send_failed" };
    }
    if (hasBlockingPending) {
      return { sent: true, pendingArmed: false, reason: "pending_busy" };
    }
    // Still try to arm pending below.
  }

  if (hasBlockingPending) {
    return { sent: true, pendingArmed: false, reason: "pending_busy" };
  }

  const session = await withTenant(tenantId, (tx) =>
    tx.chatSession.findFirst({
      where: {
        instanceId: instance.id,
        OR: [{ phone: adminDigits }, { participantRole: ChatParticipantRole.admin }],
      },
      orderBy: { lastMessageAt: "desc" },
      select: { id: true },
    }),
  );
  if (!session) {
    return { sent: true, pendingArmed: false, reason: "no_session" };
  }

  const summary = [
    `Publish Instagram post: ${label}`,
    captionBody ? `Caption:\n${captionBody}` : null,
    "Reply YES to upload to Instagram.",
  ]
    .filter(Boolean)
    .join("\n");

  const args = {
    postId: input.postId,
    userId: input.userId,
  } as Prisma.InputJsonValue;

  await withTenant(tenantId, (tx) =>
    tx.agentPendingAction.upsert({
      where: { sessionId: session.id },
      create: {
        tenantId,
        sessionId: session.id,
        actorPhone: adminDigits,
        toolName: "publish_instagram_post",
        arguments: args,
        summary,
        expiresAt: new Date(Date.now() + PENDING_TTL_MS),
      },
      update: {
        actorPhone: adminDigits,
        toolName: "publish_instagram_post",
        arguments: args,
        summary,
        expiresAt: new Date(Date.now() + PENDING_TTL_MS),
      },
    }),
  );

  return { sent: true, pendingArmed: true };
}
