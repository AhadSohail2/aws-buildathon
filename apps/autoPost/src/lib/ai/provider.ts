import type { AIProvider } from "./types";
import { aiProviderName } from "./config";
import { GeminiProvider } from "./gemini-provider";
import { OpenAIProvider } from "./openai-provider";

/**
 * Returns the active AI provider, chosen by AI_PROVIDER ("gemini" by default,
 * or "openai"). Centralized here so callers never pick a provider themselves.
 */
let cached: AIProvider | null = null;

export function getAIProvider(): AIProvider {
  if (!cached) {
    cached = aiProviderName() === "openai" ? new OpenAIProvider() : new GeminiProvider();
  }
  return cached;
}
