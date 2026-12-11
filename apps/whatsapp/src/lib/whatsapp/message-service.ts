import "server-only";

import {
  ChatParticipantRole,
  MessageDirection,
  withTenant,
  type ChatSession,
  type Message,
} from "@crackastore/db";
import { createEvolutionClient } from "@/lib/evolution/client";
import { toWhatsAppNumber } from "@/lib/whatsapp/phone";
import { getStoreInstance } from "@/lib/whatsapp/instance-service";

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

export async function sendTextMessage(input: {
  tenantId: string;
  to: string;
  text: string;
}): Promise<{ evolution: unknown; message: Message | null }> {
  const text = input.text.trim();
  if (!text) {
    throw new Error("Message text is required");
  }

  const instance = await getStoreInstance(input.tenantId);
  if (!instance) {
    throw new Error("WhatsApp instance not found. Create one first.");
  }

  const number = toWhatsAppNumber(input.to);
  const client = createEvolutionClient();
  const evolution = await client.sendText(instance.instanceName, {
    number,
    text,
  });

  const remoteJid =
    evolution.key?.remoteJid ?? `${number}@s.whatsapp.net`;
  const evolutionMessageId = evolution.key?.id ?? null;
  const tenantId = input.tenantId;

  const message = await withTenant(tenantId, async (tx) => {
    const session = await tx.chatSession.upsert({
      where: {
        instanceId_remoteJid: {
          instanceId: instance.id,
          remoteJid,
        },
      },
      create: {
        tenantId,
        instanceId: instance.id,
        remoteJid,
        phone: number,
        participantRole:
          number === instance.adminPhone
            ? ChatParticipantRole.admin
            : ChatParticipantRole.customer,
        lastMessageAt: new Date(),
      },
      update: {
        lastMessageAt: new Date(),
      },
    });

    if (evolutionMessageId) {
      return tx.message.upsert({
        where: {
          tenantId_evolutionMessageId: {
            tenantId,
            evolutionMessageId,
          },
        },
        create: {
          sessionId: session.id,
          tenantId,
          direction: MessageDirection.outbound,
          messageType: "text",
          body: text,
          evolutionMessageId,
          fromMe: true,
          rawPayload: evolution.raw as object,
          sentAt: new Date(),
        },
        update: {
          body: text,
          rawPayload: evolution.raw as object,
        },
      });
    }
    return tx.message.create({
      data: {
        sessionId: session.id,
        tenantId,
        direction: MessageDirection.outbound,
        messageType: "text",
        body: text,
        fromMe: true,
        rawPayload: evolution.raw as object,
        sentAt: new Date(),
      },
    });
  });

  return { evolution: evolution.raw, message };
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
