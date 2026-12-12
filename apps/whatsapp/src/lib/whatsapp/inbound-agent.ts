/**
 * Pure routing helpers for which inbound messages should hit the worker agent.
 * Kept free of Next/DB so unit tests can cover admin vs customer enqueue rules.
 */

export const PLAIN_TEXT_TYPES = new Set(["conversation", "extendedTextMessage", "text"]);

export const CUSTOMER_MEDIA_TYPES = new Set([
  "imageMessage",
  "audioMessage",
  "ptt",
  "videoMessage",
  "documentMessage",
  "stickerMessage",
]);

export type InboundAgentDecision =
  | { enqueue: false; reason: "outbound" | "no_body" | "unsupported_type" }
  | { enqueue: true; role: "admin" | "customer" };

/**
 * After confirmation + supply routing are ruled out: should this message be
 * enqueued on whatsapp-agent?
 */
export function decideInboundAgentEnqueue(input: {
  fromMe: boolean;
  participantRole: "admin" | "customer";
  messageType: string;
  hasBody: boolean;
}): InboundAgentDecision {
  if (input.fromMe) return { enqueue: false, reason: "outbound" };

  const isPlainText = PLAIN_TEXT_TYPES.has(input.messageType);
  const isCustomerMedia =
    input.participantRole === "customer" && CUSTOMER_MEDIA_TYPES.has(input.messageType);

  if (isPlainText && input.hasBody) {
    return { enqueue: true, role: input.participantRole };
  }
  if (isCustomerMedia) {
    return { enqueue: true, role: "customer" };
  }
  if (isPlainText && !input.hasBody) {
    return { enqueue: false, reason: "no_body" };
  }
  return { enqueue: false, reason: "unsupported_type" };
}
