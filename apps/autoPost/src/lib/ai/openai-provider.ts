import OpenAI, { toFile } from "openai";
import sharp from "sharp";
import { uploadBuffer } from "@/lib/s3";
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
} from "./types";

const DEFAULT_TEXT_MODEL = "gpt-4o";
const DEFAULT_IMAGE_MODEL = "gpt-image-2";
const DEFAULT_IMAGE_EDIT_MODEL = "gpt-image-2";
const PROVIDER_NAME = "openai";

/**
 * Lazily construct the OpenAI client so a runtime-updated OPENAI_API_KEY is
 * picked up (matches the existing lazy-init pattern in the codebase) and so the
 * absence of a key fails loudly only when AI is actually used.
 */
function getClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new AIError("OPENAI_API_KEY is not set.", "config");
  }
  return new OpenAI({ apiKey });
}

/** Map our provider-agnostic message content to the OpenAI SDK shape. */
function toOpenAIContent(
  content: string | AIContentPart[]
): OpenAI.Chat.ChatCompletionContentPart[] | string {
  if (typeof content === "string") return content;
  return content.map((part) => {
    if (part.type === "text") {
      return { type: "text", text: part.text };
    }
    return {
      type: "image_url",
      image_url: { url: part.imageUrl.url, detail: part.imageUrl.detail ?? "auto" },
    };
  });
}

function toOpenAIMessages(
  messages: AIMessage[]
): OpenAI.Chat.ChatCompletionMessageParam[] {
  return messages.map((m) => {
    if (m.role === "system") {
      return { role: "system", content: typeof m.content === "string" ? m.content : "" };
    }
    if (m.role === "assistant") {
      return { role: "assistant", content: typeof m.content === "string" ? m.content : "" };
    }
    return { role: "user", content: toOpenAIContent(m.content) };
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

export class OpenAIProvider implements AIProvider {
  readonly name = PROVIDER_NAME;
  readonly defaultTextModel = DEFAULT_TEXT_MODEL;

  async generateText(options: GenerateTextOptions): Promise<GenerateTextResult> {
    const client = getClient();
    const model = options.model ?? DEFAULT_TEXT_MODEL;
    const messages = toOpenAIMessages(buildMessages(options));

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
      throw new AIError(`OpenAI text generation failed: ${(err as Error).message}`, "text", err);
    }
    const latencyMs = Date.now() - start;

    const text = res.choices[0]?.message?.content ?? "";
    return {
      text,
      provider: PROVIDER_NAME,
      model,
      tokensUsed: res.usage?.total_tokens ?? null,
      latencyMs,
      raw: res,
    };
  }

  async generateImage(options: GenerateImageOptions): Promise<GenerateImageResult> {
    const client = getClient();
    const model = options.model ?? DEFAULT_IMAGE_MODEL;
    const size = options.size ?? "1024x1024";

    const start = Date.now();
    let res: OpenAI.Images.ImagesResponse;
    try {
      // gpt-image models return base64 by default — we upload to S3 so publish
      // APIs (e.g. Instagram) get a stable public URL.
      res = await client.images.generate({
        model,
        prompt: options.prompt,
        size,
        quality: options.quality ?? "medium",
        n: 1,
      });
    } catch (err) {
      throw new AIError(`OpenAI image generation failed: ${(err as Error).message}`, "image", err);
    }

    const datum = res.data?.[0];
    if (!datum?.b64_json) {
      throw new AIError("OpenAI image generation returned no image data.", "image");
    }

    let buffer: Buffer = Buffer.from(datum.b64_json, "base64");
    if (options.resizeTo) {
      buffer = await sharp(buffer)
        .resize(options.resizeTo.width, options.resizeTo.height, {
          fit: "cover",
          position: "centre",
        })
        .jpeg({ quality: 90 })
        .toBuffer();
    }

    const imageUrl = await uploadBuffer(options.storageKey, buffer, "image/jpeg");
    const latencyMs = Date.now() - start;

    return {
      imageUrl,
      storageKey: options.storageKey,
      provider: PROVIDER_NAME,
      model,
      prompt: options.prompt,
      revisedPrompt: datum.revised_prompt ?? null,
      latencyMs,
    };
  }

  async editImage(
    options: GenerateImageEditOptions
  ): Promise<GenerateImageEditResult> {
    const client = getClient();
    const model = options.model ?? DEFAULT_IMAGE_EDIT_MODEL;

    const start = Date.now();
    // gpt-image-1's edit endpoint takes a real file; wrap the buffer with toFile.
    const file = await toFile(options.image, "source.png", {
      type: options.imageContentType ?? "image/png",
    });

    let res: OpenAI.Images.ImagesResponse;
    try {
      res = await client.images.edit({
        model,
        image: file,
        prompt: options.prompt,
        size: options.size ?? "auto",
        n: 1,
      });
    } catch (err) {
      throw new AIError(
        `OpenAI image edit failed: ${(err as Error).message}`,
        "image",
        err
      );
    }

    // gpt-image edit endpoint returns base64 (no temporary URL to expire).
    const datum = res.data?.[0];
    if (!datum?.b64_json) {
      throw new AIError("OpenAI image edit returned no image data.", "image");
    }

    let buffer: Buffer = Buffer.from(datum.b64_json, "base64");
    if (options.resizeTo) {
      buffer = await sharp(buffer)
        .resize(options.resizeTo.width, options.resizeTo.height, {
          fit: "cover",
          position: "centre",
        })
        .jpeg({ quality: 90 })
        .toBuffer();
    }

    const imageUrl = await uploadBuffer(options.storageKey, buffer, "image/jpeg");
    const latencyMs = Date.now() - start;

    return {
      imageUrl,
      storageKey: options.storageKey,
      provider: PROVIDER_NAME,
      model,
      prompt: options.prompt,
      latencyMs,
    };
  }
}
