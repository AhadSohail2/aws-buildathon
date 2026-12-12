import { randomUUID } from "crypto";
import { db } from "@/lib/db";
import { uploadBuffer } from "@/lib/s3";
import { generateProductCaption } from "./caption";
import { renderProductPost } from "./render-post";
import { getProduct } from "./source";
import { getProductForOwner } from "./store-catalog";
import type { Product } from "./types";

/** Recorded in GeneratedPost.imageProvider for template-rendered product posts. */
export const PRODUCT_TEMPLATE_PROVIDER = "product-template";

export class ProductPostError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ProductPostError";
  }
}

/**
 * Product listing -> Instagram-ready draft post, with no AI image generation:
 *  1. use the product (store photo, name, price),
 *  2. caption with Gemini text in the brand's voice,
 *  3. render the branded template image (satori + sharp),
 *  4. upload it to S3 and save a DRAFT GeneratedPost for the user's
 *     connected Instagram account (publish from Posts -> "Publish now").
 */
export async function createProductPost(userId: string, product: Product) {
  const account = await db.connectedAccount.findFirst({
    where: { userId, platform: "INSTAGRAM", isConnected: true },
    include: { brandAnalysis: true },
  });
  if (!account) {
    throw new ProductPostError("Connect an Instagram account first.", 400);
  }

  const brand = await db.brandProfile.findUnique({ where: { userId } });
  const brandName = brand?.brandName?.trim() || account.username || "Our Store";
  const whatsappNumber = process.env.STORE_WHATSAPP_NUMBER?.trim() || null;
  const analysis = account.brandAnalysis;

  const [captioned, image] = await Promise.all([
    generateProductCaption(
      product,
      {
        brandName,
        tone: analysis?.userOverrideTone || analysis?.inferredTone || brand?.globalTone,
        audience: analysis?.audienceType,
        captionStyle: analysis?.captionStyle,
        averageHashtagCount: analysis?.averageHashtagCount,
      },
      whatsappNumber,
      userId
    ),
    renderProductPost({
      product,
      brandName,
      accentColor: brand?.primaryColor,
      whatsappNumber,
    }),
  ]);

  const key = `product-posts/${userId}/${product.id}-${randomUUID()}.jpg`;
  const imageUrl = await uploadBuffer(key, image, "image/jpeg");

  return db.generatedPost.create({
    data: {
      userId,
      accountId: account.id,
      status: "DRAFT",
      generationReason: "MANUAL_GENERATION",
      source: "AI",
      title: product.name,
      caption: captioned.caption,
      hashtags: captioned.hashtags,
      cta: captioned.cta,
      imageUrl,
      imageProvider: PRODUCT_TEMPLATE_PROVIDER,
      imageStyle: "product-card",
      // Which product this post came from (used to skip already-posted products later).
      imagePrompt: `product:${product.id}`,
      media: { create: { url: imageUrl, mimeType: "image/jpeg", provider: "s3" } },
    },
  });
}

/**
 * Load a product from the owner's Karobar store catalogue, then draft.
 * Falls back to STORE_PRODUCTS_URL / sample catalog for demos without a store.
 */
export async function createProductPostById(userId: string, productId: string) {
  const product =
    (await getProductForOwner(userId, productId)) ?? (await getProduct(productId));
  if (!product) throw new ProductPostError("Product not found.", 404);
  return createProductPost(userId, product);
}
