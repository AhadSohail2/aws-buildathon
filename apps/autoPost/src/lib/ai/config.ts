import OpenAI from "openai";
import { AIError } from "./types";

/**
 * Which AI service the app talks to, chosen with AI_PROVIDER:
 *  - "gemini" (default): Google Gemini. Text goes through Gemini's
 *    OpenAI-compatible endpoint (so the OpenAI SDK is reused); images use
 *    Gemini's native generateContent API (see gemini-provider.ts).
 *  - "openai": OpenAI (GPT-4o + gpt-image), the original setup.
 *
 * Models can be overridden with GEMINI_TEXT_MODEL / GEMINI_IMAGE_MODEL.
 */
export type AIProviderName = "gemini" | "openai";

export const GEMINI_OPENAI_BASE_URL =
  "https://generativelanguage.googleapis.com/v1beta/openai/";
export const GEMINI_NATIVE_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

const DEFAULTS = {
  gemini: { textModel: "gemini-3.5-flash", imageModel: "gemini-3.1-flash-image" },
  openai: { textModel: "gpt-4o", imageModel: "gpt-image-2" },
} as const;

export function aiProviderName(): AIProviderName {
  return process.env.AI_PROVIDER === "openai" ? "openai" : "gemini";
}

export function geminiApiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AIError("GEMINI_API_KEY is not set.", "config");
  return key;
}

function openaiApiKey(): string {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new AIError("OPENAI_API_KEY is not set.", "config");
  return key;
}

/** Text/vision model for the active provider. */
export function textModel(): string {
  return aiProviderName() === "gemini"
    ? process.env.GEMINI_TEXT_MODEL || DEFAULTS.gemini.textModel
    : DEFAULTS.openai.textModel;
}

/** Image generation/edit model for the active provider. */
export function imageModel(): string {
  return aiProviderName() === "gemini"
    ? process.env.GEMINI_IMAGE_MODEL || DEFAULTS.gemini.imageModel
    : DEFAULTS.openai.imageModel;
}

/**
 * OpenAI SDK client for chat completions against the active provider.
 * Built per call so a changed key is picked up and a missing key only fails
 * when AI is actually used.
 */
export function getChatClient(): OpenAI {
  return aiProviderName() === "gemini"
    ? new OpenAI({ apiKey: geminiApiKey(), baseURL: GEMINI_OPENAI_BASE_URL })
    : new OpenAI({ apiKey: openaiApiKey() });
}
