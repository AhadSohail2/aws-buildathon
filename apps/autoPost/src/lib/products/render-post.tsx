import { readFile } from "fs/promises";
import path from "path";
import satori from "satori";
import sharp from "sharp";
import { formatPrice } from "./source";
import type { Product } from "./types";

/**
 * Renders a branded Instagram post (1080x1350, 4:5) for a product, entirely on
 * the server: satori lays out the template as SVG, sharp rasterizes it to JPEG.
 * No AI image generation is involved; the store's own product photo is used.
 */

export const POST_WIDTH = 1080;
export const POST_HEIGHT = 1350;
const PHOTO_SIZE = 880;
/** Width of the header, name and photo column (satori adds padding outside width, so no root padding). */
const CONTENT_WIDTH = 920;

export interface RenderOptions {
  product: Product;
  brandName: string;
  /** Brand accent (hex). Falls back to a deep green when unset/invalid. */
  accentColor?: string | null;
  /** Shown under the CTA when set, e.g. "+92 300 1234567". */
  whatsappNumber?: string | null;
}

const FONT_DIR = path.join(process.cwd(), "src/lib/products/fonts");
let fontsPromise: Promise<Parameters<typeof satori>[1]["fonts"]> | null = null;

function loadFonts() {
  fontsPromise ??= Promise.all([
    readFile(path.join(FONT_DIR, "inter-tight-latin-500-normal.woff")),
    readFile(path.join(FONT_DIR, "inter-tight-latin-700-normal.woff")),
    readFile(path.join(FONT_DIR, "inter-tight-latin-800-normal.woff")),
    readFile(path.join(FONT_DIR, "instrument-serif-latin-400-normal.woff")),
  ]).then(([w500, w700, w800, serif]) => [
    { name: "Inter Tight", data: w500, weight: 500 as const, style: "normal" as const },
    { name: "Inter Tight", data: w700, weight: 700 as const, style: "normal" as const },
    { name: "Inter Tight", data: w800, weight: 800 as const, style: "normal" as const },
    { name: "Instrument Serif", data: serif, weight: 400 as const, style: "normal" as const },
  ]);
  return fontsPromise;
}

const HEX = /^#(?:[0-9a-fA-F]{3}){1,2}$/;

/** Download the store photo and square-crop it to the template's photo slot. */
async function productPhotoDataUrl(imageUrl: string): Promise<string> {
  const res = await fetch(imageUrl);
  if (!res.ok) {
    throw new Error(`Could not download product photo (${res.status}) from ${imageUrl}`);
  }
  const input = Buffer.from(await res.arrayBuffer());
  const jpeg = await sharp(input)
    .rotate() // respect EXIF orientation
    .resize(PHOTO_SIZE, PHOTO_SIZE, { fit: "cover", position: "attention" })
    .jpeg({ quality: 88 })
    .toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
}

export async function renderProductPost(options: RenderOptions): Promise<Buffer> {
  const { product, brandName } = options;
  const accent = options.accentColor && HEX.test(options.accentColor) ? options.accentColor : "#1F3D2B";
  const [fonts, photo] = await Promise.all([loadFonts(), productPhotoDataUrl(product.imageUrl)]);

  const price = formatPrice(product.price, product.currency);
  const wasPrice =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? formatPrice(product.compareAtPrice, product.currency)
      : null;

  const svg = await satori(
    <div
      style={{
        width: POST_WIDTH,
        height: POST_HEIGHT,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        backgroundColor: "#F6F1E9",
        fontFamily: "Inter Tight",
        color: "#1B1B1B",
      }}
    >
      {/* Brand + category */}
      <div style={{ marginTop: 44, width: CONTENT_WIDTH, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontFamily: "Instrument Serif", fontSize: 60, color: accent }}>{brandName}</div>
        {product.category ? (
          <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: 3, color: "#6B6B6B" }}>
            {product.category.toUpperCase()}
          </div>
        ) : null}
      </div>

      {/* Product photo + price badge */}
      <div style={{ display: "flex", position: "relative", marginTop: 28, width: PHOTO_SIZE, height: PHOTO_SIZE }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={photo} width={PHOTO_SIZE} height={PHOTO_SIZE} style={{ borderRadius: 36 }} />
        <div
          style={{
            position: "absolute",
            right: 28,
            bottom: 28,
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            backgroundColor: accent,
            color: "#FFFFFF",
            borderRadius: 28,
            padding: "18px 30px",
            boxShadow: "0 10px 30px rgba(0,0,0,0.25)",
          }}
        >
          {wasPrice ? (
            <div style={{ fontSize: 28, fontWeight: 500, opacity: 0.8, textDecoration: "line-through" }}>{wasPrice}</div>
          ) : null}
          <div style={{ fontSize: 54, fontWeight: 800 }}>{price}</div>
        </div>
      </div>

      {/* Product name */}
      <div
        style={{
          marginTop: 30,
          width: CONTENT_WIDTH,
          display: "flex",
          justifyContent: "center",
          textAlign: "center",
          fontSize: 50,
          fontWeight: 800,
          lineHeight: 1.1,
        }}
      >
        {product.name}
      </div>

      {/* CTA */}
      <div
        style={{
          marginTop: "auto",
          marginBottom: 56,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          backgroundColor: "#25D366",
          color: "#FFFFFF",
          borderRadius: 999,
          padding: options.whatsappNumber ? "16px 64px" : "26px 64px",
        }}
      >
        <div style={{ fontSize: 40, fontWeight: 800 }}>Order on WhatsApp</div>
        {options.whatsappNumber ? (
          <div style={{ fontSize: 28, fontWeight: 700, opacity: 0.95 }}>{options.whatsappNumber}</div>
        ) : null}
      </div>
    </div>,
    { width: POST_WIDTH, height: POST_HEIGHT, fonts }
  );

  return sharp(Buffer.from(svg)).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}

export interface BrandCardOptions {
  brandName: string;
  /** Main text on the card, e.g. the post topic. */
  headline: string;
  accentColor?: string | null;
  whatsappNumber?: string | null;
  width?: number;
  height?: number;
}

/**
 * Text-only branded card in the same style as the product template (brand
 * name, headline, "Order on WhatsApp" CTA). Used as the post image when AI
 * image generation is unavailable, e.g. the Gemini image quota is used up.
 */
export async function renderBrandCard(options: BrandCardOptions): Promise<Buffer> {
  const width = options.width ?? POST_WIDTH;
  const height = options.height ?? POST_HEIGHT;
  const s = Math.min(width / POST_WIDTH, height / POST_HEIGHT);
  const accent = options.accentColor && HEX.test(options.accentColor) ? options.accentColor : "#1F3D2B";
  const fonts = await loadFonts();

  let headline = options.headline.trim().replace(/\s+/g, " ");
  if (headline.length > 140) headline = headline.slice(0, 137).trimEnd() + "…";
  const headlineSize = (headline.length > 90 ? 72 : headline.length > 50 ? 88 : 104) * s;

  const svg = await satori(
    <div
      style={{
        width,
        height,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        backgroundColor: "#F6F1E9",
        fontFamily: "Inter Tight",
        color: "#1B1B1B",
      }}
    >
      <div style={{ marginTop: 56 * s, display: "flex", fontFamily: "Instrument Serif", fontSize: 64 * s, color: accent }}>
        {options.brandName}
      </div>
      <div style={{ marginTop: 18 * s, width: 120 * s, height: 6 * s, backgroundColor: accent, borderRadius: 3 * s, display: "flex" }} />

      <div
        style={{
          flexGrow: 1,
          width: width - 160 * s,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          fontFamily: "Instrument Serif",
          fontSize: headlineSize,
          lineHeight: 1.08,
          color: accent,
        }}
      >
        {headline}
      </div>

      <div
        style={{
          marginBottom: 64 * s,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          backgroundColor: "#25D366",
          color: "#FFFFFF",
          borderRadius: 999,
          padding: options.whatsappNumber ? `${16 * s}px ${64 * s}px` : `${26 * s}px ${64 * s}px`,
        }}
      >
        <div style={{ fontSize: 40 * s, fontWeight: 800 }}>Order on WhatsApp</div>
        {options.whatsappNumber ? (
          <div style={{ fontSize: 28 * s, fontWeight: 700, opacity: 0.95 }}>{options.whatsappNumber}</div>
        ) : null}
      </div>
    </div>,
    { width, height, fonts }
  );

  return sharp(Buffer.from(svg)).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}
