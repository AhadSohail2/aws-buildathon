/**
 * Provider-agnostic AI layer types.
 *
 * The rest of the app talks to AI exclusively through the `AIProvider` interface
 * so providers can be swapped without touching callers. Implemented: Gemini
 * (default) and OpenAI, selected with AI_PROVIDER (see config.ts).
 */

/** A single piece of multimodal message content (text or an image reference). */
export type AIContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; imageUrl: { url: string; detail?: "low" | "high" | "auto" } };

export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string | AIContentPart[];
}

export interface GenerateTextOptions {
  /** Model id. Defaults to the provider's configured text model. */
  model?: string;
  /** Convenience: a system prompt used when `messages` is not supplied. */
  system?: string;
  /** Convenience: a single user prompt used when `messages` is not supplied. */
  prompt?: string;
  /** Full message list. Takes precedence over `system`/`prompt` when provided. */
  messages?: AIMessage[];
  /** Force a strict JSON object response. */
  jsonMode?: boolean;
  temperature?: number;
  maxTokens?: number;
}

export interface GenerateTextResult {
  text: string;
  provider: string;
  model: string;
  tokensUsed: number | null;
  latencyMs: number;
  /** Raw provider response, for debugging/auditing. */
  raw: unknown;
}

/** Sizes natively supported by gpt-image models. */
export type ImageSize = "1024x1024" | "1536x1024" | "1024x1536" | "auto";

/** Quality levels for gpt-image generation. */
export type ImageQuality = "low" | "medium" | "high" | "auto";

export interface GenerateImageOptions {
  prompt: string;
  /** Native generation size. Defaults to "1024x1024". */
  size?: ImageSize;
  quality?: ImageQuality;
  model?: string;
  /**
   * Full S3 object key the generated image will be stored at
   * (e.g. "generated-posts/{userId}/{accountId}/{date}-{uuid}.jpg").
   */
  storageKey: string;
  /**
   * Optional exact output dimensions. The native image is cover-cropped/resized
   * with sharp to these dims before upload (used for platform aspect ratios such
   * as Instagram's 1080x1350). When omitted the native image is stored as-is.
   */
  resizeTo?: { width: number; height: number };
}

export interface GenerateImageResult {
  /** Public, durable S3 URL (safe to hand to platform publish APIs). */
  imageUrl: string;
  storageKey: string;
  provider: string;
  model: string;
  prompt: string;
  /** The prompt the model actually used after rewriting, if returned. */
  revisedPrompt: string | null;
  latencyMs: number;
}

/** Sizes natively supported by the gpt-image-1 edit endpoint. */
export type ImageEditSize = "1024x1024" | "1536x1024" | "1024x1536" | "auto";

export interface GenerateImageEditOptions {
  /** Natural-language instruction describing the change to make. */
  prompt: string;
  /** Raw bytes of the source image to edit. */
  image: Buffer;
  /** Mime type of the source image. Defaults to "image/png". */
  imageContentType?: string;
  /** Native edit size. Defaults to "auto". */
  size?: ImageEditSize;
  model?: string;
  /** Full S3 object key the edited image will be stored at. */
  storageKey: string;
  /** Optional exact output dimensions (cover-cropped with sharp before upload). */
  resizeTo?: { width: number; height: number };
}

export interface GenerateImageEditResult {
  /** Public, durable S3 URL of the edited image. */
  imageUrl: string;
  storageKey: string;
  provider: string;
  model: string;
  prompt: string;
  latencyMs: number;
}

export interface AIProvider {
  readonly name: string;
  /** Text model used when a call does not pass `model` (recorded in metadata). */
  readonly defaultTextModel: string;
  generateText(options: GenerateTextOptions): Promise<GenerateTextResult>;
  generateImage(options: GenerateImageOptions): Promise<GenerateImageResult>;
  /** Edit an existing image from a text instruction (gpt-image-1). */
  editImage(options: GenerateImageEditOptions): Promise<GenerateImageEditResult>;
}

/** Thrown for any failure inside the AI layer so callers can catch a single type. */
export class AIError extends Error {
  constructor(
    message: string,
    readonly kind: "config" | "text" | "image" | "parse" = "text",
    readonly cause?: unknown
  ) {
    super(message);
    this.name = "AIError";
  }
}
