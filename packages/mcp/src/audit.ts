import { withTenant, type Prisma } from "@crackastore/db";
import type { StoreAgentContext } from "./context";

const MAX_JSON_CHARS = 8_000;

function truncateJson(value: unknown): Prisma.InputJsonValue {
  const raw = JSON.stringify(value ?? null) ?? "null";
  if (raw.length <= MAX_JSON_CHARS) {
    return value as Prisma.InputJsonValue;
  }
  return {
    _truncated: true,
    preview: raw.slice(0, MAX_JSON_CHARS),
  };
}

/** Persist one tool call for the store (RLS via withTenant). Also logs a short line. */
export async function recordToolCall(
  ctx: StoreAgentContext,
  input: {
    toolName: string;
    arguments: unknown;
    result?: unknown;
    error?: string;
  },
): Promise<void> {
  console.info(
    JSON.stringify({
      scope: "agent-tool",
      storeId: ctx.storeId,
      phone: ctx.actorPhone,
      tool: input.toolName,
      ok: !input.error,
      error: input.error,
    }),
  );

  await withTenant(ctx.storeId, (tx) =>
    tx.agentToolCall.create({
      data: {
        tenantId: ctx.storeId,
        sessionId: ctx.sessionId,
        actorPhone: ctx.actorPhone,
        toolName: input.toolName,
        arguments: truncateJson(input.arguments),
        result: input.result === undefined ? undefined : truncateJson(input.result),
        error: input.error?.slice(0, 2000),
      },
    }),
  );
}

/** Run a tool handler, audit success or failure, and return the result. */
export async function auditedToolCall<T>(
  ctx: StoreAgentContext,
  toolName: string,
  args: unknown,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    const result = await fn();
    await recordToolCall(ctx, { toolName, arguments: args, result });
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await recordToolCall(ctx, { toolName, arguments: args, error: message });
    throw error;
  }
}
