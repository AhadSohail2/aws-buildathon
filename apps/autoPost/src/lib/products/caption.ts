import { z } from "zod";
import { generateText, parseJsonResponse } from "@/lib/ai/call";
import { formatPrice } from "./source";
import type { Product } from "./types";

export interface BrandVoice {
  brandName: string;
  tone?: string | null;
  audience?: string | null;
  captionStyle?: string | null;
  averageHashtagCount?: number | null;
}

export interface ProductCaption {
  caption: string;
  hashtags: string[];
  cta: string;
}

const CaptionSchema = z.object({
  caption: z.string().min(1),
  hashtags: z.array(z.string()).default([]),
});

/** Gemini (text) writes the caption in the brand's voice; the CTA is added verbatim. */
export async function generateProductCaption(
  product: Product,
  voice: BrandVoice,
  whatsappNumber: string | null,
  userId?: string
): Promise<ProductCaption> {
  const price = formatPrice(product.price, product.currency);
  const was =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? formatPrice(product.compareAtPrice, product.currency)
      : null;
  const hashtagCount = Math.min(Math.max(voice.averageHashtagCount ?? 5, 3), 8);

  const result = await generateText(
    {
      jsonMode: true,
      temperature: 0.8,
      system:
        `You write Instagram captions for the shop "${voice.brandName}". ` +
        `Tone: ${voice.tone || "warm, friendly and concise"}. ` +
        (voice.audience ? `Audience: ${voice.audience}. ` : "") +
        (voice.captionStyle ? `Caption style: ${voice.captionStyle}. ` : "") +
        "Write in English. Never invent facts (materials, sizes, delivery times) that are not in the product details. " +
        "Do not include hashtags or a call to action in the caption text; they are added separately. " +
        'Return JSON only: {"caption": string, "hashtags": string[]}.',
      prompt:
        `Product: ${product.name}\n` +
        (product.category ? `Category: ${product.category}\n` : "") +
        `Price: ${price}${was ? ` (was ${was})` : ""}\n` +
        (product.description ? `Details: ${product.description}\n` : "") +
        `\nWrite a 2-4 sentence caption that mentions the price, and ${hashtagCount} relevant hashtags (without #).`,
    },
    { userId }
  );

  const parsed = CaptionSchema.parse(parseJsonResponse<unknown>(result.text));
  const cta = whatsappNumber
    ? `Order on WhatsApp: ${whatsappNumber}`
    : "Order on WhatsApp - message us to place your order.";

  return {
    caption: `${parsed.caption.trim()}\n\n${cta}`,
    hashtags: parsed.hashtags
      .map((t) => t.replace(/^#+/, "").replace(/\s+/g, "").trim())
      .filter(Boolean)
      .slice(0, hashtagCount),
    cta,
  };
}
