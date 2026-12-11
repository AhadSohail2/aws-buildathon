import { MessageDirection, withTenant } from "@crackastore/db";
import type { ModelMessage } from "ai";

const HISTORY_LIMIT = 20;

/**
 * Load recent chat turns for the model. Inbound → user, outbound → assistant.
 * Empty bodies and raw payloads are dropped.
 */
export async function loadSessionMessages(
  storeId: string,
  sessionId: string,
  limit = HISTORY_LIMIT,
): Promise<ModelMessage[]> {
  const rows = await withTenant(storeId, (tx) =>
    tx.message.findMany({
      where: { sessionId, tenantId: storeId },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(limit, 1), 50),
      select: {
        direction: true,
        body: true,
        createdAt: true,
      },
    }),
  );

  const chronological = [...rows].reverse();
  const messages: ModelMessage[] = [];

  for (const row of chronological) {
    const text = row.body?.trim();
    if (!text) continue;
    if (row.direction === MessageDirection.inbound) {
      messages.push({ role: "user", content: text });
    } else {
      messages.push({ role: "assistant", content: text });
    }
  }

  return messages;
}
