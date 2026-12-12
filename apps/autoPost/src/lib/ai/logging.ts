import { db } from "@/lib/db";

/**
 * Persist a single AI generation to `generation_histories` for auditing, cost
 * tracking, and debugging. Logging never throws — a failed log must not break
 * the generation it is recording.
 */
export interface GenerationLogInput {
  userId: string;
  postId?: string | null;
  provider: string;
  model: string;
  prompt: string;
  response: string;
  tokensUsed?: number | null;
  latencyMs?: number | null;
}

export async function logGeneration(input: GenerationLogInput): Promise<void> {
  try {
    await db.generationHistory.create({
      data: {
        userId: input.userId,
        postId: input.postId ?? null,
        provider: input.provider,
        model: input.model,
        prompt: input.prompt,
        response: input.response,
        tokensUsed: input.tokensUsed ?? null,
        latencyMs: input.latencyMs ?? null,
      },
    });
  } catch (err) {
    console.error("[AI] Failed to write GenerationHistory:", (err as Error).message);
  }
}
