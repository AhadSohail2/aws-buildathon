import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

export type AiProvider = "openai" | "anthropic";

export function resolveAiProvider(): AiProvider {
  const raw = (process.env.AI_PROVIDER ?? "openai").trim().toLowerCase();
  if (raw === "anthropic") return "anthropic";
  if (raw === "openai") return "openai";
  throw new Error(`AI_PROVIDER must be openai or anthropic (got ${raw})`);
}

/** Build the chat model from env: AI_API_KEY, AI_PROVIDER, AI_MODEL. */
export function createAdminModel(): LanguageModel {
  const apiKey = process.env.AI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("AI_API_KEY is not set");
  }

  const provider = resolveAiProvider();
  const modelId =
    process.env.AI_MODEL?.trim() ||
    (provider === "anthropic" ? "claude-sonnet-4-5" : "gpt-4.1-mini");

  if (provider === "anthropic") {
    return createAnthropic({ apiKey })(modelId);
  }
  return createOpenAI({ apiKey })(modelId);
}
