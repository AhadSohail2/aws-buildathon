export type EvolutionApiConfig = {
  apiUrl: string;
  apiKey: string;
};

export type EvolutionConfig = EvolutionApiConfig & {
  webhookUrl: string;
  webhookSecret: string;
};

/** API credentials only — enough to send messages. */
export function getEvolutionApiConfig(): EvolutionApiConfig {
  const apiUrl = process.env.EVOLUTION_API_URL?.replace(/\/$/, "");
  const apiKey = process.env.EVOLUTION_API_KEY;

  if (!apiUrl) {
    throw new Error("EVOLUTION_API_URL is not set");
  }
  if (!apiKey) {
    throw new Error("EVOLUTION_API_KEY is not set");
  }

  return { apiUrl, apiKey };
}

/** Full Evolution config including webhook settings for instance create/connect. */
export function getEvolutionConfig(): EvolutionConfig {
  const api = getEvolutionApiConfig();
  const webhookUrl = process.env.EVOLUTION_WEBHOOK_URL;
  const webhookSecret = process.env.EVOLUTION_WEBHOOK_SECRET;

  if (!webhookUrl) {
    throw new Error("EVOLUTION_WEBHOOK_URL is not set");
  }
  if (!webhookSecret) {
    throw new Error("EVOLUTION_WEBHOOK_SECRET is not set");
  }

  return { ...api, webhookUrl, webhookSecret };
}

export const WEBHOOK_SECRET_HEADER = "x-wapas-webhook-secret";

export const EVOLUTION_WEBHOOK_EVENTS = [
  "QRCODE_UPDATED",
  "CONNECTION_UPDATE",
  "MESSAGES_UPSERT",
] as const;
