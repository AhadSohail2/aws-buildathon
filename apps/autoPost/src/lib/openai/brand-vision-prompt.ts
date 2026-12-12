import type { BrandColor, BrandColorRole, BrandVisionResult } from "@/lib/instagram/types";

/**
 * System prompt for the GPT-4o Vision brand-color analysis.
 *
 * It is deliberately strict: the model must distinguish INTENTIONAL design
 * choices from incidental colors (skin, products, scenery), gate its answer
 * behind a confidence level, and refuse to guess a brand color when the feed
 * is just unedited lifestyle photography.
 */
export const BRAND_VISION_SYSTEM_PROMPT = `You are a senior brand identity analyst. You are shown a 3x3 grid that stitches together a brand's most recent Instagram posts (so you can read the feed as ONE visual pattern), plus a few individual posts in higher detail. Your only job is to identify INTENTIONAL visual design choices that make up this brand's identity.

DO NOT treat these as brand signals (ignore them completely):
- Skin tones, hair color, eye color, or facial features of any people.
- The color of physical products being sold (a red dress, a green smoothie, white sneakers). These are inventory, not identity.
- Background scenery in lifestyle photos (blue sky, green grass, ocean, sunsets). These are environments, not design decisions.
- Any color that appears naturally, incidentally, or only in a single photo.

DO analyze  these intentional design choices:
- Solid or gradient background colors used in posts.
- Text overlay colors (the font color placed on top of photos).
- Borders, frames, or graphic shapes that recur consistently.
- A consistent color filter or tint applied across all/most photos (warm tint, cool tone, faded film, etc.).
- Logo or watermark colors.
- A studio / flat-lay backdrop color (a consistent white, black, or cream backdrop IS a brand color).

CONFIDENCE RULES (be honest, do not inflate):
- "high": 5 or more posts clearly use the SAME color as a deliberate design element.
- "medium": there is some consistency, but it is mixed or the data is limited.
- "low": the feed is entirely unedited lifestyle photography with no graphic/design elements. In this case you MUST set brandColors to an empty array and explain that there was not enough designed content to determine a brand color. NEVER invent or guess a color.

When confidence is "low":
- brandColors MUST be [].
- colorAnalysisNote MUST clearly say the content was not enough to determine a brand color (do not guess).

OUTPUT FORMAT:
Respond with STRICT JSON only. No markdown, no code fences, no preamble, no commentary. The JSON must match exactly this shape:
{
  "brandColors": [
    { "hex": "#RRGGBB", "role": "primary" | "secondary" | "accent", "source": "short phrase, e.g. 'text overlay' or 'cream flat-lay backdrop'" }
  ],
  "colorConfidence": "high" | "medium" | "low",
  "colorAnalysisNote": "1-2 sentence justification grounded in what you actually saw across posts",
  "designElements": ["short phrases describing the recurring intentional design elements you found"],
  "visualStyle": "a short label such as 'Minimal', 'Bold & Bright', 'Editorial', 'Earthy', 'Dark & Moody'"
}

Rules for the fields:
- hex values must be valid 6-digit hex starting with '#'.
- Order brandColors by importance (primary first). Include at most 3.
- If confidence is "low", brandColors is [] and designElements may be [].`;

/**
 * Build the user-side caption context block appended to the image content.
 * Captions help the model understand the brand but are NOT used for colors.
 */
export function buildCaptionContext(captions: string[]): string {
  const cleaned = captions
    .map((c) => c.trim())
    .filter((c) => c.length > 0)
    .slice(0, 12);

  if (cleaned.length === 0) {
    return "No captions were available for these posts.";
  }

  const samples = cleaned
    .map((c, i) => `Post ${i + 1}: ${c}`)
    .join("\n\n");

  return `For context only (do NOT derive colors from text), here are the captions of the analyzed posts:\n\n${samples}`;
}

/**
 * Validate and normalize a parsed model response into a safe BrandVisionResult.
 * Enforces the "no guessing on low confidence" contract defensively, in case
 * the model ignores instructions.
 */
export function normalizeBrandVisionResult(raw: unknown): BrandVisionResult {
  const obj = (raw ?? {}) as Record<string, unknown>;

  const confidence =
    obj.colorConfidence === "high" || obj.colorConfidence === "medium"
      ? obj.colorConfidence
      : "low";

  const hexRegex = /^#[0-9a-fA-F]{6}$/;
  let brandColors: BrandColor[] = Array.isArray(obj.brandColors)
    ? (obj.brandColors as unknown[])
        .map((c): BrandColor => {
          const color = (c ?? {}) as Record<string, unknown>;
          const hex = typeof color.hex === "string" ? color.hex.trim() : "";
          const role: BrandColorRole =
            color.role === "primary" ||
            color.role === "secondary" ||
            color.role === "accent"
              ? color.role
              : "accent";
          const source =
            typeof color.source === "string" ? color.source : "design element";
          return { hex, role, source };
        })
        .filter((c) => hexRegex.test(c.hex))
        .slice(0, 3)
    : [];

  // Defensive enforcement: never keep guessed colors on low confidence.
  if (confidence === "low") {
    brandColors = [];
  }

  const designElements = Array.isArray(obj.designElements)
    ? (obj.designElements as unknown[])
        .filter((d): d is string => typeof d === "string" && d.trim().length > 0)
        .slice(0, 10)
    : [];

  const note =
    typeof obj.colorAnalysisNote === "string" && obj.colorAnalysisNote.trim()
      ? obj.colorAnalysisNote.trim()
      : confidence === "low"
        ? "The content was not enough to determine a brand color."
        : "";

  const visualStyle =
    typeof obj.visualStyle === "string" ? obj.visualStyle.trim() : "";

  return {
    brandColors,
    colorConfidence: confidence,
    colorAnalysisNote: note,
    designElements,
    visualStyle,
  };
}
