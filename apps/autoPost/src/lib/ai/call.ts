import { getAIProvider } from "./provider";
import { logGeneration } from "./logging";
import {
  AIError,
  type AIMessage,
  type GenerateImageEditOptions,
  type GenerateImageEditResult,
  type GenerateImageOptions,
  type GenerateImageResult,
  type GenerateTextOptions,
  type GenerateTextResult,
} from "./types";

/** Optional context used to attribute a generation in `generation_histories`. */
export interface GenerationContext {
  userId?: string;
  postId?: string | null;
}

function summarizeForLog(options: GenerateTextOptions): string {
  if (options.messages) {
    return options.messages
      .map((m: AIMessage) => {
        const content =
          typeof m.content === "string"
            ? m.content
            : m.content
                .map((p) => (p.type === "text" ? p.text : "[image]"))
                .join(" ");
        return `${m.role}: ${content}`;
      })
      .join("\n");
  }
  return [options.system, options.prompt].filter(Boolean).join("\n");
}

/**
 * Centralized text generation. All app text generation should go through here
 * (never call the provider/OpenAI directly from routes or components).
 * Logs to `generation_histories` when a `userId` is supplied.
 */
export async function generateText(
  options: GenerateTextOptions,
  context: GenerationContext = {}
): Promise<GenerateTextResult> {
  const result = await getAIProvider().generateText(options);

  if (context.userId) {
    await logGeneration({
      userId: context.userId,
      postId: context.postId,
      provider: result.provider,
      model: result.model,
      prompt: summarizeForLog(options),
      response: result.text,
      tokensUsed: result.tokensUsed,
      latencyMs: result.latencyMs,
    });
  }

  return result;
}

/**
 * Centralized image generation (gpt-image → durable public S3 URL).
 * Logs to `generation_histories` when a `userId` is supplied.
 */
export async function generateImage(
  options: GenerateImageOptions,
  context: GenerationContext = {}
): Promise<GenerateImageResult> {
  const result = await getAIProvider().generateImage(options);

  if (context.userId) {
    await logGeneration({
      userId: context.userId,
      postId: context.postId,
      provider: result.provider,
      model: result.model,
      prompt: options.prompt,
      response: result.revisedPrompt ?? result.imageUrl,
      latencyMs: result.latencyMs,
    });
  }

  return result;
}

/**
 * Centralized image editing (gpt-image-1 → durable public S3 URL).
 * Logs to `generation_histories` when a `userId` is supplied.
 */
export async function editImage(
  options: GenerateImageEditOptions,
  context: GenerationContext = {}
): Promise<GenerateImageEditResult> {
  const result = await getAIProvider().editImage(options);

  if (context.userId) {
    await logGeneration({
      userId: context.userId,
      postId: context.postId,
      provider: result.provider,
      model: result.model,
      prompt: options.prompt,
      response: result.imageUrl,
      latencyMs: result.latencyMs,
    });
  }

  return result;
}

/**
 * Parse a JSON response from a model, tolerating accidental markdown fences.
 * Throws an AIError("parse") on failure so callers can implement a strict retry.
 */
export function parseJsonResponse<T>(text: string): T {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch (err) {
    throw new AIError("Failed to parse model JSON response.", "parse", err);
  }
}
