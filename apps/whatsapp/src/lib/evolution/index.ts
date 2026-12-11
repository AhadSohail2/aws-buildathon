export { EvolutionClient, createEvolutionClient } from "@/lib/evolution/client";
export {
  EVOLUTION_WEBHOOK_EVENTS,
  WEBHOOK_SECRET_HEADER,
  getEvolutionConfig,
} from "@/lib/evolution/config";
export {
  EvolutionApiError,
  type ConnectResult,
  type ConnectionStateResult,
  type CreateInstanceResult,
  type SendTextResult,
} from "@/lib/evolution/types";
