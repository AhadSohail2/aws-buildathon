export {
  EvolutionClient,
  createEvolutionClient,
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
export { sendTextMessage } from "./send";
export { instanceNameForStore, mapEvolutionStateToStatus } from "./status";
export {
  connectForQr,
  createOrGetInstance,
  listRecentMessages,
  refreshConnection,
  updateAdminPhone,
} from "./admin";
