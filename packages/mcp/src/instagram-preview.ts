/**
 * Pull imageUrl + caption from a generate_instagram_post tool result embedded
 * in a generateText() response. Handles MCP JSON text wrappers and AI SDK shapes.
 */

export type InstagramDraftPreview = {
  imageUrl: string;
  caption?: string;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  try {
    return asRecord(JSON.parse(text));
  } catch {
    return null;
  }
}

/** Unwrap MCP / AI SDK tool payload into a plain object. */
export function parseToolPayload(raw: unknown): Record<string, unknown> | null {
  if (raw == null) return null;
  if (typeof raw === "string") return parseJsonObject(raw);

  const obj = asRecord(raw);
  if (!obj) return null;

  if (typeof obj.status === "string" || typeof obj.imageUrl === "string") {
    return obj;
  }

  if (Array.isArray(obj.content)) {
    for (const part of obj.content) {
      const p = asRecord(part);
      if (p && p.type === "text" && typeof p.text === "string") {
        const parsed = parseJsonObject(p.text);
        if (parsed) return parsed;
      }
    }
  }

  if ("output" in obj) return parseToolPayload(obj.output);
  if ("result" in obj) return parseToolPayload(obj.result);
  if ("value" in obj) return parseToolPayload(obj.value);

  return obj;
}

function toolNameOf(entry: Record<string, unknown>): string {
  if (typeof entry.toolName === "string") return entry.toolName;
  if (typeof entry.tool === "string") return entry.tool;
  if (typeof entry.name === "string") return entry.name;
  return "";
}

function previewFromPayload(payload: Record<string, unknown> | null): InstagramDraftPreview | null {
  if (!payload) return null;
  if (payload.status !== "confirmation_required") return null;
  const imageUrl = typeof payload.imageUrl === "string" ? payload.imageUrl.trim() : "";
  if (!imageUrl) return null;
  const caption =
    typeof payload.caption === "string" && payload.caption.trim()
      ? payload.caption.trim()
      : undefined;
  return { imageUrl, caption };
}

/**
 * Scan generateText steps for the latest generate_instagram_post draft preview.
 */
export function extractInstagramDraftPreview(result: {
  steps?: unknown;
}): InstagramDraftPreview | null {
  if (!Array.isArray(result.steps)) return null;

  let found: InstagramDraftPreview | null = null;
  for (const step of result.steps) {
    const stepObj = asRecord(step);
    if (!stepObj) continue;
    const toolResults = stepObj.toolResults ?? stepObj.content;
    if (!Array.isArray(toolResults)) continue;

    for (const entry of toolResults) {
      const item = asRecord(entry);
      if (!item) continue;
      if (toolNameOf(item) !== "generate_instagram_post") continue;
      const payload = parseToolPayload(item.result ?? item.output ?? item);
      const preview = previewFromPayload(payload);
      if (preview) found = preview;
    }
  }
  return found;
}
