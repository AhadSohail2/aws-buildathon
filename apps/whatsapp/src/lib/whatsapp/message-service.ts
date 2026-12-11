import "server-only";

import {
  withTenant,
  type ChatSession,
  type Message,
} from "@crackastore/db";
import {
  createEvolutionClient,
  getStoreInstance,
  sendTextMessage,
} from "@crackastore/gateway";

export { sendTextMessage, getStoreInstance };

export async function listRecentMessages(
  tenantId: string,
  options?: { limit?: number; sessionId?: string },
): Promise<Array<Message & { session: Pick<ChatSession, "id" | "phone" | "participantRole" | "displayName"> }>> {
  const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);

  return withTenant(tenantId, (tx) =>
    tx.message.findMany({
      where: {
        tenantId,
        ...(options?.sessionId ? { sessionId: options.sessionId } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: {
        session: {
          select: {
            id: true,
            phone: true,
            participantRole: true,
            displayName: true,
          },
        },
      },
    }),
  );
}

export async function listSessions(tenantId: string, limit = 50) {
  return withTenant(tenantId, (tx) =>
    tx.chatSession.findMany({
      where: { tenantId },
      orderBy: [{ lastMessageAt: "desc" }, { createdAt: "desc" }],
      take: Math.min(Math.max(limit, 1), 100),
    }),
  );
}

/** Thin helper for later AI / sync use — reads Evolution history, not our DB. */
export async function findEvolutionMessages(input: {
  tenantId: string;
  remoteJid: string;
  page?: number;
  offset?: number;
}) {
  const instance = await getStoreInstance(input.tenantId);
  if (!instance) {
    throw new Error("WhatsApp instance not found. Create one first.");
  }

  const client = createEvolutionClient();
  return client.findMessages(instance.instanceName, {
    remoteJid: input.remoteJid,
    page: input.page,
    offset: input.offset,
  });
}
