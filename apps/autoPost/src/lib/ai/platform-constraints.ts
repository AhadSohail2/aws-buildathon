import type { Platform } from "@prisma/client";
import type { ImageSize } from "./types";

export interface PlatformConstraints {
  captionLimit: number;
  /** gpt-image native generation size closest to the target aspect ratio. */
  imageSize: ImageSize;
  /** Exact pixel dimensions stored in S3 after sharp resize. */
  outputDimensions: { width: number; height: number };
  hashtagGuidance: string;
}

const CONSTRAINTS: Record<Platform, PlatformConstraints> = {
  INSTAGRAM: {
    captionLimit: 2200,
    imageSize: "1024x1536",
    outputDimensions: { width: 1080, height: 1350 },
    hashtagGuidance: "Use 5–15 relevant hashtags; mix broad and niche tags.",
  },
  LINKEDIN: {
    captionLimit: 3000,
    imageSize: "1536x1024",
    outputDimensions: { width: 1200, height: 627 },
    hashtagGuidance: "Use 3–5 professional hashtags at the end of the caption.",
  },
  FACEBOOK: {
    captionLimit: 63206,
    imageSize: "1536x1024",
    outputDimensions: { width: 1200, height: 630 },
    hashtagGuidance: "Use 1–3 hashtags sparingly; Facebook audiences prefer minimal tags.",
  },
  TWITTER: {
    captionLimit: 280,
    imageSize: "1536x1024",
    outputDimensions: { width: 1200, height: 675 },
    hashtagGuidance: "Use 1–2 hashtags maximum.",
  },
  TIKTOK: {
    captionLimit: 2200,
    imageSize: "1024x1536",
    outputDimensions: { width: 1080, height: 1920 },
    hashtagGuidance: "Use 3–5 trending and niche hashtags.",
  },
};

export function getPlatformConstraints(platform: Platform): PlatformConstraints {
  return CONSTRAINTS[platform];
}

export function formatPlatformName(platform: Platform): string {
  return platform.charAt(0) + platform.slice(1).toLowerCase();
}
