/**
 * Shared types for the Instagram brand-analysis pipeline.
 */

export type InstagramMediaType = "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";

/** Raw child item inside a carousel, as returned by the Graph API. */
export interface InstagramMediaChild {
  id: string;
  media_type: InstagramMediaType;
  media_url?: string;
}

/** Raw media item as returned by graph.facebook.com/{ig-user-id}/media. */
export interface InstagramMediaItem {
  id: string;
  caption?: string;
  media_type: InstagramMediaType;
  media_url?: string;
  thumbnail_url?: string;
  timestamp?: string;
  children?: {
    data: InstagramMediaChild[];
  };
}

/** A normalized image post we will analyze (videos/reels are excluded). */
export interface ImagePost {
  id: string;
  imageUrl: string;
  caption: string;
}

/** Roles a detected brand color can play. */
export type BrandColorRole = "primary" | "secondary" | "accent";

/** A single brand color detected by the vision model. */
export interface BrandColor {
  hex: string;
  role: BrandColorRole;
  /** Where this color came from, e.g. "text overlay", "flat-lay backdrop". */
  source: string;
  // Index signature lets this serialize cleanly into Prisma's Json input type.
  [key: string]: string;
}

export type ColorConfidence = "high" | "medium" | "low";

/** Strict JSON shape returned by the GPT-4o vision brand analysis. */
export interface BrandVisionResult {
  brandColors: BrandColor[];
  colorConfidence: ColorConfidence;
  colorAnalysisNote: string;
  designElements: string[];
  visualStyle: string;
}
