export {
  EvolutionClient,
  createEvolutionClient,
  normalizeMediaPayload,
  EVOLUTION_WEBHOOK_EVENTS,
  WEBHOOK_SECRET_HEADER,
  getEvolutionApiConfig,
  getEvolutionConfig,
  EvolutionApiError,
  type EvolutionApiConfig,
  type EvolutionConfig,
  type EvolutionConnectionState,
  type ConnectResult,
  type ConnectionStateResult,
  type CreateInstanceInput,
  type CreateInstanceResult,
  type FindMessagesInput,
  type SendMediaInput,
  type SendMediaResult,
  type SendTextInput,
  type SendTextResult,
} from "./evolution/index";

export {
  normalizePhone,
  phonesMatch,
  phoneFromRemoteJid,
  toWhatsAppNumber,
} from "./phone";

export { getStoreInstance } from "./instance";
export { sendTextMessage, sendImageMessage, type SendImageMessageInput } from "./send";
export { instanceNameForStore, mapEvolutionStateToStatus } from "./status";
export {
  connectForQr,
  countChatSessions,
  createOrGetInstance,
  disconnectInstance,
  getChatSession,
  listChatSessions,
  listRecentMessages,
  refreshConnection,
  updateAdminPhone,
  type ChatSessionCounts,
  type ChatSessionLastMessage,
  type ChatSessionListItem,
  type ChatSessionRoleFilter,
} from "./admin";
