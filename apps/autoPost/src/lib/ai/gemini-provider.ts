import type OpenAI from "openai";
import sharp from "sharp";
import { uploadBuffer } from "@/lib/s3";
import {
  GEMINI_NATIVE_BASE_URL,
  geminiApiKey,
  getChatClient,
  imageModel,
  textModel,
} from "./config";
import {
  AIError,
  type AIContentPart,
  type AIMessage,
  type AIProvider,
  type GenerateImageEditOptions,
  type GenerateImageEditResult,
  type GenerateImageOptions,
  type GenerateImageResult,
  type GenerateTextOptions,
  type GenerateTextResult,
  type ImageSize,
} from "./types";

const PROVIDER_NAME = "gemini";

/** Map our message content to the OpenAI-compatible shape Gemini accepts. */
function toChatContent(
  content: string | AIContentPart[]
): OpenAI.Chat.ChatCompletionContentPart[] | string {
  if (typeof content === "string") return content;
  return content.map((part) =>
    part.type === "text"
      ? { type: "text", text: part.text }
      : // `detail` is an OpenAI-only hint; Gemini does not use it.
        { type: "image_url", image_url: { url: part.imageUrl.url } }
  );
}

function toChatMessages(messages: AIMessage[]): OpenAI.Chat.ChatCompletionMessageParam[] {
  return messages.map((m) => {
    if (m.role === "system") {
      return { role: "system", content: typeof m.content === "string" ? m.content : "" };
    }
    if (m.role === "assistant") {
      return { role: "assistant", content: typeof m.content === "string" ? m.content : "" };
    }
    return { role: "user", content: toChatContent(m.content) };
  });
}

function buildMessages(options: GenerateTextOptions): AIMessage[] {
  if (options.messages && options.messages.length > 0) return options.messages;
  const messages: AIMessage[] = [];
  if (options.system) messages.push({ role: "system", content: options.system });
  if (options.prompt) messages.push({ role: "user", content: options.prompt });
  if (messages.length === 0) {
    throw new AIError("generateText requires `messages`, or `prompt`/`system`.", "text");
  }
  return messages;
}

/** Closest Gemini aspect ratio for our size presets ("auto" = model default). */
function aspectRatioFor(size: ImageSize | undefined): string | undefined {
  switch (size) {
    case "1024x1024":
      return "1:1";
    case "1536x1024":
      return "3:2";
    case "1024x1536":
      return "2:3";
    default:
      return undefined;
  }
}

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType?: string; data?: string };
}

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: GeminiPart[] }; finishReason?: string }>;
  promptFeedback?: { blockReason?: string };
  error?: { code?: number; message?: string; status?: string };
}

/**
 * Generate (or, with `source`, edit) an image with Gemini's native
 * generateContent API. The OpenAI-compatible endpoint has no image-edit
 * equivalent, so both paths use this one call.
 */
async function geminiImage(
  prompt: string,
  aspectRatio: string | undefined,
  source?: { data: Buffer; mimeType: string }
): Promise<{ buffer: Buffer; model: string }> {
  const model = imageModel();
  const parts: GeminiPart[] = [];
  if (source) {
    parts.push({ inlineData: { mimeType: source.mimeType, data: source.data.toString("base64") } });
  }
  parts.push({ text: prompt });

  const res = await fetch(
    `${GEMINI_NATIVE_BASE_URL}/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": geminiApiKey() },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
          ...(aspectRatio ? { imageConfig: { aspectRatio } } : {}),
        },
      }),
    }
  );

  const json = (await res.json().catch(() => ({}))) as GeminiResponse;
  if (!res.ok) {
    throw new AIError(
      `Gemini image request failed (${res.status} ${json.error?.status ?? ""}): ${json.error?.message ?? "no details"}`,
      "image"
    );
  }

  const candidate = json.candidates?.[0];
  const image = candidate?.content?.parts?.find((p) => p.inlineData?.data);
  if (!image?.inlineData?.data) {
    const said = candidate?.content?.parts?.find((p) => p.text)?.text?.slice(0, 200);
    throw new AIError(
      `Gemini returned no image (finishReason=${candidate?.finishReason ?? "none"}, ` +
        `blockReason=${json.promptFeedback?.blockReason ?? "none"}${said ? `, text="${said}"` : ""}).`,
      "image"
    );
  }
  return { buffer: Buffer.from(image.inlineData.data, "base64"), model };
}

/** Optional cover-crop to exact dimensions, then JPEG (matches the stored content type). */
async function toJpeg(buffer: Buffer, resizeTo?: { width: number; height: number }) {
  let img = sharp(buffer);
  if (resizeTo) {
    img = img.resize(resizeTo.width, resizeTo.height, { fit: "cover", position: "centre" });
  }
  return img.jpeg({ quality: 90 }).toBuffer();
}

export class GeminiProvider implements AIProvider {
  readonly name = PROVIDER_NAME;

  get defaultTextModel(): string {
    return textModel();
  }

  async generateText(options: GenerateTextOptions): Promise<GenerateTextResult> {
    const client = getChatClient();
    const model = options.model ?? textModel();
    const messages = toChatMessages(buildMessages(options));

    const start = Date.now();
    let res: OpenAI.Chat.ChatCompletion;
    try {
      res = await client.chat.completions.create({
        model,
        messages,
        temperature: options.temperature,
        max_tokens: options.maxTokens,
        response_format: options.jsonMode ? { type: "json_object" } : undefined,
      });
    } catch (err) {
      throw new AIError(`Gemini text generation failed: ${(err as Error).message}`, "text", err);
    }

    return {
      text: res.choices[0]?.message?.content ?? "",
      provider: PROVIDER_NAME,
      model,
      tokensUsed: res.usage?.total_tokens ?? null,
      latencyMs: Date.now() - start,
      raw: res,
    };
  }

  async generateImage(options: GenerateImageOptions): Promise<GenerateImageResult> {
    const start = Date.now();
    const { buffer, model } = await geminiImage(options.prompt, aspectRatioFor(options.size));
    const jpeg = await toJpeg(buffer, options.resizeTo);
    const imageUrl = await uploadBuffer(options.storageKey, jpeg, "image/jpeg");

    return {
      imageUrl,
      storageKey: options.storageKey,
      provider: PROVIDER_NAME,
      model,
      prompt: options.prompt,
      revisedPrompt: null,
      latencyMs: Date.now() - start,
    };
  }

  async editImage(options: GenerateImageEditOptions): Promise<GenerateImageEditResult> {
    const start = Date.now();
    const { buffer, model } = await geminiImage(options.prompt, aspectRatioFor(options.size), {
      data: options.image,
      mimeType: options.imageContentType ?? "image/png",
    });
    const jpeg = await toJpeg(buffer, options.resizeTo);
    const imageUrl = await uploadBuffer(options.storageKey, jpeg, "image/jpeg");

    return {
      imageUrl,
      storageKey: options.storageKey,
      provider: PROVIDER_NAME,
      model,
      prompt: options.prompt,
      latencyMs: Date.now() - start,
    };
  }
}
