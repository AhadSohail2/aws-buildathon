import {
  ChatParticipantRole,
  MessageDirection,
  prisma,
  type Message,
  type ChatSession,
} from "@wapas/database";
import { createEvolutionClient } from "@/lib/evolution/client";
import { toWhatsAppNumber } from "@/lib/whatsapp/phone";
import { getStoreInstance } from "@/lib/whatsapp/instance-service";

export async function listRecentMessages(
  storeId: string,
  options?: { limit?: number; sessionId?: string },
): Promise<Array<Message & { session: Pick<ChatSession, "id" | "phone" | "participantRole" | "displayName"> }>> {
  const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);

  return prisma.message.findMany({
    where: {
      storeId,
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
  });
}

export async function listSessions(storeId: string, limit = 50) {
  return prisma.chatSession.findMany({
    where: { storeId },
    orderBy: [{ lastMessageAt: "desc" }, { createdAt: "desc" }],
    take: Math.min(Math.max(limit, 1), 100),
  });
}

export async function sendTextMessage(input: {
  storeId: string;
  to: string;
  text: string;
}): Promise<{ evolution: unknown; message: Message | null }> {
  const text = input.text.trim();
  if (!text) {
    throw new Error("Message text is required");
  }

  const instance = await getStoreInstance(input.storeId);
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

  const session = await prisma.chatSession.upsert({
    where: {
      instanceId_remoteJid: {
        instanceId: instance.id,
        remoteJid,
      },
    },
    create: {
      storeId: input.storeId,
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

  let message: Message | null = null;
  if (evolutionMessageId) {
    message = await prisma.message.upsert({
      where: {
        storeId_evolutionMessageId: {
          storeId: input.storeId,
          evolutionMessageId,
        },
      },
      create: {
        sessionId: session.id,
        storeId: input.storeId,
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
  } else {
    message = await prisma.message.create({
      data: {
        sessionId: session.id,
        storeId: input.storeId,
        direction: MessageDirection.outbound,
        messageType: "text",
        body: text,
        fromMe: true,
        rawPayload: evolution.raw as object,
        sentAt: new Date(),
      },
    });
  }

  return { evolution: evolution.raw, message };
}

/** Thin helper for later AI / sync use — reads Evolution history, not our DB. */
export async function findEvolutionMessages(input: {
  storeId: string;
  remoteJid: string;
  page?: number;
  offset?: number;
}) {
  const instance = await getStoreInstance(input.storeId);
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
