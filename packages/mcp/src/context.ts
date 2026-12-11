/**
 * Closed over when the MCP server is built for one admin chat.
 * Tool arguments never include store/tenant ids — those come from here only.
 */
export type StoreAgentContext = {
  /** Store id (tenantId). Never exposed to the model. */
  storeId: string;
  sessionId: string;
  actorPhone: string;
  /**
   * Outbound WhatsApp for send_whatsapp commits.
   * Injected by the worker (gateway.sendTextMessage) so this package
   * does not depend on Evolution.
   */
  sendWhatsApp: (input: { to: string; text: string }) => Promise<void>;
};
