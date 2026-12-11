export type EvolutionConfig = {
  apiUrl: string;
  apiKey: string;
  webhookUrl: string;
  webhookSecret: string;
};

export function getEvolutionConfig(): EvolutionConfig {
  const apiUrl = process.env.EVOLUTION_API_URL?.replace(/\/$/, "");
  const apiKey = process.env.EVOLUTION_API_KEY;
  const webhookUrl = process.env.EVOLUTION_WEBHOOK_URL;
  const webhookSecret = process.env.EVOLUTION_WEBHOOK_SECRET;

  if (!apiUrl) {
    throw new Error("EVOLUTION_API_URL is not set");
  }
  if (!apiKey) {
    throw new Error("EVOLUTION_API_KEY is not set");
  }
  if (!webhookUrl) {
    throw new Error("EVOLUTION_WEBHOOK_URL is not set");
  }
  if (!webhookSecret) {
    throw new Error("EVOLUTION_WEBHOOK_SECRET is not set");
  }

  return { apiUrl, apiKey, webhookUrl, webhookSecret };
}

export const WEBHOOK_SECRET_HEADER = "x-wapas-webhook-secret";

export const EVOLUTION_WEBHOOK_EVENTS = [
  "QRCODE_UPDATED",
  "CONNECTION_UPDATE",
  "MESSAGES_UPSERT",
] as const;
