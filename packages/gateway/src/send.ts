import {
  ChatParticipantRole,
  MessageDirection,
  withTenant,
  type Message,
} from "@crackastore/db";
import { createEvolutionClient } from "./evolution/client";
import { getStoreInstance } from "./instance";
import { toWhatsAppNumber } from "./phone";

/**
 * Send a WhatsApp text through Evolution and persist the outbound row.
 * Agents and webhooks must use this — never call Evolution sendText directly.
 */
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

  const remoteJid = evolution.key?.remoteJid ?? `${number}@s.whatsapp.net`;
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
