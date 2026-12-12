import { isSafeColor, storeThemeStyle, type StoreTheme } from "@crackastore/ui";
import type { CSSProperties } from "react";
import type { ImageRef } from "./blocks";
import { isObj, parseImage } from "./validate";

/**
 * Store-wide look beyond colours: type, corners, buttons, inputs, logo,
 * product cards and social profiles. Stored per tenant (draft + published),
 * applied as CSS variables and data attributes on the storefront wrapper
 * (see the [data-store-look] rules in app/globals.css).
 */

export type FontKey =
  | "fraunces" | "playfair" | "lora" | "cormorant" | "eb-garamond" | "bodoni" | "baskerville" | "cinzel"
  | "dm-sans" | "inter" | "space-grotesk" | "nunito" | "montserrat" | "josefin" | "outfit" | "work-sans"
  | "manrope" | "raleway" | "jost" | "jakarta" | "syne";
export type Corners = "sharp" | "soft" | "round";
export type ButtonShape = "pill" | "rounded" | "square";
export type ButtonStyle = "solid" | "outline";
export type Size = "sm" | "md" | "lg";
export type TextCase = "normal" | "upper";
export type HeadingWeight = "regular" | "semibold" | "bold";
export type InputStyle = "outline" | "filled" | "underline";
export type InputCorners = "sharp" | "soft" | "round" | "pill";
export type CardAspect = "square" | "portrait" | "landscape";

export interface StoreDesign {
  headingFont: FontKey;
  bodyFont: FontKey;
  headingWeight: HeadingWeight;
  headingCase: TextCase;
  /** Heading sizes relative to the default scale. */
  headingSize: Size;
  /** Body text sizes relative to the default scale. */
  textSize: Size;
  corners: Corners;
  buttons: ButtonShape;
  buttonStyle: ButtonStyle;
  buttonSize: Size;
  buttonCase: TextCase;
  inputStyle: InputStyle;
  inputCorners: InputCorners;
  logo: ImageRef | null;
  /** Logo height in the header on tablets and computers, px. */
  logoHeight: number;
  /** Logo height in the header on phones, px. */
  logoMobileHeight: number;
  /** Footer shows the logo image (true) or the store name. */
  footerLogo: boolean;
  /** Browser tab and home-screen icon. */
  favicon: ImageRef | null;
  cardAspect: CardAspect;
  /** Show the "-20%" badge on discounted product cards. */
  saleBadge: boolean;
  social: { instagram: string; facebook: string; tiktok: string; youtube: string };
  /** Floating WhatsApp chat button on every storefront page. */
  whatsappButton: {
    enabled: boolean;
    /** Prefill for wa.me; empty uses a default “I want to place an order” line. */
    message: string;
    /** Override number; empty uses Settings → Store. */
    number: string;
  };
}

export const STORE_FONTS: Record<FontKey, { label: string; kind: "serif" | "sans" | "display" }> = {
  fraunces: { label: "Fraunces", kind: "serif" },
  playfair: { label: "Playfair Display", kind: "serif" },
  lora: { label: "Lora", kind: "serif" },
  cormorant: { label: "Cormorant", kind: "serif" },
  "eb-garamond": { label: "EB Garamond", kind: "serif" },
  bodoni: { label: "Bodoni Moda", kind: "serif" },
  baskerville: { label: "Libre Baskerville", kind: "serif" },
  "dm-sans": { label: "DM Sans", kind: "sans" },
  inter: { label: "Inter", kind: "sans" },
  "work-sans": { label: "Work Sans", kind: "sans" },
  manrope: { label: "Manrope", kind: "sans" },
  jakarta: { label: "Plus Jakarta Sans", kind: "sans" },
  outfit: { label: "Outfit", kind: "sans" },
  montserrat: { label: "Montserrat", kind: "sans" },
  raleway: { label: "Raleway", kind: "sans" },
  jost: { label: "Jost", kind: "sans" },
  nunito: { label: "Nunito", kind: "sans" },
  "space-grotesk": { label: "Space Grotesk", kind: "display" },
  josefin: { label: "Josefin Sans", kind: "display" },
  syne: { label: "Syne", kind: "display" },
  cinzel: { label: "Cinzel", kind: "display" },
};

export const FONT_KEYS = Object.keys(STORE_FONTS) as FontKey[];

/** CSS font-family for a store font (variables come from app/fonts-store.ts). */
export const fontFamily = (key: FontKey) => `var(--font-s-${key})`;

/** Ready-made heading + body pairings offered above the font pickers. */
export const FONT_PAIRS: Array<{ name: string; heading: FontKey; body: FontKey }> = [
  { name: "Classic", heading: "fraunces", body: "dm-sans" },
  { name: "Elegant", heading: "playfair", body: "dm-sans" },
  { name: "Editorial", heading: "lora", body: "inter" },
  { name: "Luxe", heading: "cormorant", body: "montserrat" },
  { name: "Couture", heading: "bodoni", body: "jost" },
  { name: "Heritage", heading: "cinzel", body: "eb-garamond" },
  { name: "Modern", heading: "space-grotesk", body: "inter" },
  { name: "Bold", heading: "syne", body: "manrope" },
  { name: "Fresh", heading: "outfit", body: "work-sans" },
  { name: "Friendly", heading: "nunito", body: "nunito" },
];

/** Pairs saved by the first version of the theme panel. */
const LEGACY_PAIRS: Record<string, [FontKey, FontKey]> = {
  classic: ["fraunces", "dm-sans"],
  elegant: ["playfair", "dm-sans"],
  editorial: ["lora", "inter"],
  modern: ["space-grotesk", "inter"],
  friendly: ["nunito", "nunito"],
  minimal: ["inter", "inter"],
};

const CORNERS: Record<Corners, { card: string; row: string; segment: string; badge: string }> = {
  sharp: { card: "0px", row: "0px", segment: "0px", badge: "0px" },
  soft: { card: "14px", row: "10px", segment: "6px", badge: "4px" },
  round: { card: "22px", row: "13px", segment: "8px", badge: "6px" },
};

const INPUT_RADIUS: Record<InputCorners, string> = { sharp: "0px", soft: "6px", round: "12px", pill: "999px" };
const BUTTON_RADIUS: Record<ButtonShape, string> = { pill: "999px", rounded: "10px", square: "0px" };
const BUTTON_SIZE: Record<Size, { h: string; px: string; text: string }> = {
  sm: { h: "2.5rem", px: "1.125rem", text: "14px" },
  md: { h: "3rem", px: "1.5rem", text: "15px" },
  lg: { h: "3.5rem", px: "2rem", text: "16px" },
};
const HEADING_WEIGHT: Record<HeadingWeight, string> = { regular: "400", semibold: "600", bold: "700" };

/** Platform type scale (packages/ui/src/styles/index.css), px: size and line height. */
const BODY_SCALE = { "2xs": [11, 14], xs: [12, 16], sm: [13, 18], base: [14, 20], md: [15, 22], lg: [17, 24] } as const;
const HEADING_SCALE = { title: [22, 28], heading: [28, 34], stat: [40, 44], hero: [44, 50], jumbo: [64, 64] } as const;
const SCALE: Record<Size, { body: number; heading: number }> = {
  sm: { body: 0.94, heading: 0.86 },
  md: { body: 1, heading: 1 },
  lg: { body: 1.08, heading: 1.16 },
};

export const DEFAULT_DESIGN: StoreDesign = {
  headingFont: "fraunces",
  bodyFont: "dm-sans",
  headingWeight: "semibold",
  headingCase: "normal",
  headingSize: "md",
  textSize: "md",
  corners: "round",
  buttons: "pill",
  buttonStyle: "solid",
  buttonSize: "md",
  buttonCase: "normal",
  inputStyle: "outline",
  inputCorners: "round",
  logo: null,
  logoHeight: 36,
  logoMobileHeight: 30,
  footerLogo: true,
  favicon: null,
  cardAspect: "square",
  saleBadge: true,
  social: { instagram: "", facebook: "", tiktok: "", youtube: "" },
  whatsappButton: { enabled: false, message: "", number: "" },
};

const SOCIAL_HOSTS: Record<keyof StoreDesign["social"], RegExp> = {
  instagram: /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._-]{1,60}\/?$/,
  facebook: /^https:\/\/(www\.|m\.)?(facebook|fb)\.com\/[A-Za-z0-9._\-/?=]{1,100}$/,
  tiktok: /^https:\/\/(www\.)?tiktok\.com\/@[A-Za-z0-9._-]{1,60}\/?$/,
  youtube: /^https:\/\/(www\.)?youtube\.com\/(@|c\/|channel\/)[A-Za-z0-9._-]{1,80}\/?$/,
};

/**
 * Keep a typed phone number only when it can become a wa.me link
 * (same digit rules as whatsappHref in catalog.ts).
 */
export function normaliseWhatsappNumber(value: unknown): string {
  if (typeof value !== "string") return "";
  const v = value.trim().slice(0, 24);
  if (!v) return "";
  const digits = v.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15 ? v : "";
}

/** Accept a profile URL or a bare @handle; anything else is rejected (""). */
export function normaliseSocial(kind: keyof StoreDesign["social"], value: unknown): string {
  if (typeof value !== "string") return "";
  let v = value.trim().slice(0, 200);
  if (!v) return "";
  if (/^@?[A-Za-z0-9._-]{1,60}$/.test(v)) {
    const handle = v.replace(/^@/, "");
    v = {
      instagram: `https://instagram.com/${handle}`,
      facebook: `https://facebook.com/${handle}`,
      tiktok: `https://tiktok.com/@${handle}`,
      youtube: `https://youtube.com/@${handle}`,
    }[kind];
  }
  if (!v.startsWith("https://")) v = `https://${v.replace(/^http:\/\//, "")}`;
  return SOCIAL_HOSTS[kind].test(v) ? v : "";
}

function pick<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(v as T) ? (v as T) : fallback;
}

function px(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" && Number.isFinite(v) ? Math.round(v) : fallback;
  return Math.max(min, Math.min(max, n));
}

const SIZES = ["sm", "md", "lg"] as const;
const CASES = ["normal", "upper"] as const;

export function parseDesign(input: unknown, opts: { tenantId?: string } = {}): StoreDesign {
  if (!isObj(input)) {
    return { ...DEFAULT_DESIGN, social: { ...DEFAULT_DESIGN.social }, whatsappButton: { ...DEFAULT_DESIGN.whatsappButton } };
  }
  const d = DEFAULT_DESIGN;
  const social = isObj(input.social) ? input.social : {};
  const legacy = typeof input.fonts === "string" ? LEGACY_PAIRS[input.fonts] : undefined;
  const logoHeight = px(input.logoHeight, 20, 120, d.logoHeight);
  return {
    headingFont: pick(input.headingFont, FONT_KEYS, legacy?.[0] ?? d.headingFont),
    bodyFont: pick(input.bodyFont, FONT_KEYS, legacy?.[1] ?? d.bodyFont),
    headingWeight: pick(input.headingWeight, ["regular", "semibold", "bold"] as const, d.headingWeight),
    headingCase: pick(input.headingCase, CASES, d.headingCase),
    headingSize: pick(input.headingSize, SIZES, d.headingSize),
    textSize: pick(input.textSize, SIZES, d.textSize),
    corners: pick(input.corners, ["sharp", "soft", "round"] as const, d.corners),
    buttons: pick(input.buttons, ["pill", "rounded", "square"] as const, d.buttons),
    buttonStyle: pick(input.buttonStyle, ["solid", "outline"] as const, d.buttonStyle),
    buttonSize: pick(input.buttonSize, SIZES, d.buttonSize),
    buttonCase: pick(input.buttonCase, CASES, d.buttonCase),
    inputStyle: pick(input.inputStyle, ["outline", "filled", "underline"] as const, d.inputStyle),
    inputCorners: pick(input.inputCorners, ["sharp", "soft", "round", "pill"] as const, d.inputCorners),
    logo: parseImage(input.logo, opts.tenantId),
    logoHeight,
    // Stores saved before phones had their own size keep one height, capped to fit a phone header.
    logoMobileHeight: px(input.logoMobileHeight, 16, 64, Math.min(logoHeight, 40)),
    footerLogo: typeof input.footerLogo === "boolean" ? input.footerLogo : d.footerLogo,
    favicon: parseImage(input.favicon, opts.tenantId),
    cardAspect: pick(input.cardAspect, ["square", "portrait", "landscape"] as const, d.cardAspect),
    saleBadge: typeof input.saleBadge === "boolean" ? input.saleBadge : d.saleBadge,
    social: {
      instagram: normaliseSocial("instagram", social.instagram),
      facebook: normaliseSocial("facebook", social.facebook),
      tiktok: normaliseSocial("tiktok", social.tiktok),
      youtube: normaliseSocial("youtube", social.youtube),
    },
    whatsappButton: (() => {
      const raw = isObj(input.whatsappButton) ? input.whatsappButton : {};
      const message = typeof raw.message === "string" ? raw.message.trim().slice(0, 200) : d.whatsappButton.message;
      return {
        enabled: typeof raw.enabled === "boolean" ? raw.enabled : d.whatsappButton.enabled,
        message,
        number: normaliseWhatsappNumber(raw.number),
      };
    })(),
  };
}

const THEME_KEYS: Array<keyof StoreTheme> = ["primary", "background", "accent", "secondary", "onPrimary"];

/** Colours from the browser: every key must be a plain hex colour. */
export function parseTheme(input: unknown, fallback?: StoreTheme): StoreTheme {
  if (isObj(input) && THEME_KEYS.every((k) => typeof input[k] === "string" && isSafeColor(input[k] as string))) {
    return Object.fromEntries(THEME_KEYS.map((k) => [k, input[k]])) as unknown as StoreTheme;
  }
  if (fallback) return fallback;
  throw new Error("Theme colours must be hex");
}

/** Everything a storefront needs to paint itself. */
export interface StoreLook {
  theme: StoreTheme;
  design: StoreDesign;
}

const round = (n: number) => `${Math.round(n * 10) / 10}px`;

/**
 * CSS variables for a storefront wrapper: colours, fonts, type scale,
 * corners, buttons and inputs. The fonts point the platform variables at
 * store fonts (--font-s-*), which never refer back, so there is no cycle.
 */
export function storeLookStyle({ theme, design }: StoreLook): CSSProperties {
  const c = CORNERS[design.corners];
  const scale = SCALE[design.textSize].body;
  const hScale = SCALE[design.headingSize].heading;
  const type: Record<string, string> = {};
  for (const [k, [size, lh]] of Object.entries(BODY_SCALE)) {
    type[`--text-${k}`] = round(size * scale);
    type[`--text-${k}--line-height`] = round(lh * scale);
  }
  for (const [k, [size, lh]] of Object.entries(HEADING_SCALE)) {
    type[`--text-${k}`] = round(size * hScale);
    type[`--text-${k}--line-height`] = round(lh * hScale);
  }
  const btn = BUTTON_SIZE[design.buttonSize];
  const upper = design.headingCase === "upper";
  return {
    ...storeThemeStyle(theme),
    /* Platform theme reads --font-source-serif / --font-hanken; keep legacy aliases too. */
    "--font-source-serif": fontFamily(design.headingFont),
    "--font-hanken": fontFamily(design.bodyFont),
    "--font-fraunces": fontFamily(design.headingFont),
    "--font-dm-sans": fontFamily(design.bodyFont),
    ...type,
    "--tracking-display": upper ? "0.04em" : "-0.015em",
    "--tracking-display-lg": upper ? "0.03em" : "-0.02em",
    "--store-heading-weight": HEADING_WEIGHT[design.headingWeight],
    "--store-heading-case": upper ? "uppercase" : "none",
    "--shape-card": c.card,
    "--shape-row": c.row,
    "--shape-input": INPUT_RADIUS[design.inputCorners],
    "--shape-segment": c.segment,
    "--shape-badge": c.badge,
    "--shape-pill": BUTTON_RADIUS[design.buttons],
    "--store-btn-radius": BUTTON_RADIUS[design.buttons],
    "--store-btn-h": btn.h,
    "--store-btn-px": btn.px,
    "--store-btn-text": btn.text,
    "--store-btn-case": design.buttonCase === "upper" ? "uppercase" : "none",
    "--store-btn-tracking": design.buttonCase === "upper" ? "0.06em" : "normal",
    "--store-logo-h": `${design.logoHeight}px`,
    "--store-logo-h-sm": `${design.logoMobileHeight}px`,
  } as CSSProperties;
}

/** Data attributes for the same wrapper: the CSS rules switch on these. */
export function storeLookAttrs(design: StoreDesign): Record<string, string> {
  return { "data-store-look": "", "data-buttons": design.buttonStyle, "data-inputs": design.inputStyle };
}

/** Colour palettes offered in the editor's Theme panel. */
export const THEME_PRESETS: Array<{ name: string; theme: StoreTheme }> = [
  { name: "Linen", theme: { primary: "#5E6A72", background: "#F8F7F4", accent: "#C9B39A", secondary: "#8A968C", onPrimary: "#FFFFFF" } },
  { name: "Blush", theme: { primary: "#B0707C", background: "#FBF7F7", accent: "#E5C9B8", secondary: "#6E5A5E", onPrimary: "#FFFFFF" } },
  { name: "Seafoam", theme: { primary: "#3F7A72", background: "#F5F8F6", accent: "#D2C2A4", secondary: "#2A4E49", onPrimary: "#FFFFFF" } },
  { name: "Olive", theme: { primary: "#6B7A56", background: "#F7F6F0", accent: "#CDB892", secondary: "#3E4636", onPrimary: "#FFFFFF" } },
  { name: "Classic", theme: { primary: "#9C3D2A", background: "#F7EFE2", accent: "#E2A93B", secondary: "#2D6A6A", onPrimary: "#FFFCF5" } },
  { name: "Emerald", theme: { primary: "#1E6B4E", background: "#F4F1E8", accent: "#D9B44A", secondary: "#14201B", onPrimary: "#FFFCF5" } },
  { name: "Midnight", theme: { primary: "#1F2A44", background: "#F5F3EF", accent: "#C8A165", secondary: "#6B4E3D", onPrimary: "#FFFFFF" } },
  { name: "Rose", theme: { primary: "#B23A5B", background: "#FBF1F2", accent: "#F2B5C4", secondary: "#5B2A3A", onPrimary: "#FFFFFF" } },
  { name: "Indigo", theme: { primary: "#3B3F8F", background: "#F3F3F8", accent: "#F0B429", secondary: "#2B6CB0", onPrimary: "#FFFFFF" } },
  { name: "Mono", theme: { primary: "#111111", background: "#FFFFFF", accent: "#E5E5E5", secondary: "#444444", onPrimary: "#FFFFFF" } },
  { name: "Maroon", theme: { primary: "#6B1E2E", background: "#F6EEDF", accent: "#C9973B", secondary: "#1F3B4D", onPrimary: "#FFF8EC" } },
  { name: "Coral", theme: { primary: "#D94F30", background: "#FFF8F0", accent: "#FFC857", secondary: "#29335C", onPrimary: "#FFFFFF" } },
  { name: "Sage", theme: { primary: "#4F6F52", background: "#F5F2EA", accent: "#E8C07D", secondary: "#2F3E33", onPrimary: "#FFFFFF" } },
];

/** The parts of the look a ready-made theme sets; logo, icon, social and WhatsApp stay the merchant's. */
export type ThemeStyle = Omit<
  StoreDesign,
  "logo" | "logoHeight" | "logoMobileHeight" | "footerLogo" | "favicon" | "social" | "saleBadge" | "whatsappButton"
>;

export interface StoreThemePreset {
  id: string;
  name: string;
  description: string;
  theme: StoreTheme;
  style: ThemeStyle;
}

const base: ThemeStyle = {
  headingFont: "fraunces", bodyFont: "dm-sans", headingWeight: "semibold", headingCase: "normal", headingSize: "md", textSize: "md",
  corners: "round", buttons: "pill", buttonStyle: "solid", buttonSize: "md", buttonCase: "normal",
  inputStyle: "outline", inputCorners: "round", cardAspect: "square",
};

const palette = (name: string): StoreTheme => {
  const found = THEME_PRESETS.find((p) => p.name === name)?.theme;
  if (!found) throw new Error(`Missing theme palette: ${name}`);
  return found;
};

/** The four light clothing looks the theme panel leads with. */
export const FEATURED_THEME_IDS = ["linen", "blush", "seafoam", "olive"] as const;

/** Complete looks a merchant applies in one click, then fine-tunes. Featured ids come first. */
export const STORE_THEMES: StoreThemePreset[] = [
  {
    id: "linen", name: "Linen", description: "Soft stone and sand. Airy type for everyday kurtas and cotton.",
    theme: palette("Linen"),
    style: { ...base, headingFont: "outfit", bodyFont: "work-sans", headingWeight: "regular", corners: "soft", buttons: "pill", inputCorners: "pill", cardAspect: "portrait" },
  },
  {
    id: "blush", name: "Blush", description: "Dusty rose and peach. Tall photos, soft edges for lawn and formals.",
    theme: palette("Blush"),
    style: { ...base, headingFont: "playfair", bodyFont: "jost", corners: "soft", buttons: "rounded", inputCorners: "soft", cardAspect: "portrait" },
  },
  {
    id: "seafoam", name: "Seafoam", description: "Muted teal on cool paper. Light serif headings for summer wear.",
    theme: palette("Seafoam"),
    style: { ...base, headingFont: "lora", bodyFont: "manrope", headingWeight: "regular", corners: "soft", buttons: "pill", inputCorners: "pill" },
  },
  {
    id: "olive", name: "Olive", description: "Sage cloth and warm trim. Calm, lightweight look for khaddar shops.",
    theme: palette("Olive"),
    style: { ...base, headingFont: "fraunces", bodyFont: "dm-sans", headingWeight: "regular", corners: "soft", buttons: "rounded", inputCorners: "soft", cardAspect: "portrait" },
  },
  // Older featured looks stay available under More.
  {
    id: "clothing", name: "Clothing", description: "Soft rose, tall product photos and elegant serif headings for apparel.",
    theme: palette("Rose"),
    style: { ...base, headingFont: "playfair", bodyFont: "jost", corners: "soft", buttons: "rounded", inputCorners: "soft", cardAspect: "portrait" },
  },
  {
    id: "general", name: "General store", description: "Warm and crafted. A clear default for everyday shops.",
    theme: palette("Classic"), style: base,
  },
  {
    id: "minimal", name: "Minimal", description: "Clean monochrome grotesk with outline buttons.",
    theme: palette("Mono"),
    style: {
      ...base, headingFont: "space-grotesk", bodyFont: "inter", headingWeight: "bold",
      corners: "sharp", buttons: "square", buttonStyle: "outline", inputStyle: "filled", inputCorners: "sharp", cardAspect: "landscape",
    },
  },
  {
    id: "bold", name: "Bold", description: "Big indigo headlines, uppercase buttons, made to stand out.",
    theme: palette("Indigo"),
    style: { ...base, headingFont: "syne", bodyFont: "manrope", headingWeight: "bold", headingSize: "lg", corners: "soft", buttons: "rounded", buttonCase: "upper", inputCorners: "soft" },
  },
  // Kept so stores that already matched these names still light up in the panel.
  {
    id: "classic", name: "Classic", description: "Warm and crafted. The CrackAStore default.",
    theme: palette("Classic"), style: base,
  },
  {
    id: "boutique", name: "Boutique", description: "Soft rose, elegant serif headings and tall product photos.",
    theme: palette("Rose"),
    style: { ...base, headingFont: "playfair", bodyFont: "jost", corners: "soft", buttons: "rounded", inputCorners: "soft", cardAspect: "portrait" },
  },
  {
    id: "luxe", name: "Luxe", description: "Midnight and gold, refined capitals, sharp edges.",
    theme: palette("Midnight"),
    style: {
      ...base, headingFont: "cormorant", bodyFont: "montserrat", headingWeight: "regular", headingCase: "upper", headingSize: "lg",
      corners: "sharp", buttons: "square", buttonCase: "upper", inputStyle: "underline", inputCorners: "sharp", cardAspect: "portrait",
    },
  },
  {
    id: "couture", name: "Couture", description: "Black and white fashion house with high-contrast type.",
    theme: palette("Mono"),
    style: {
      ...base, headingFont: "bodoni", bodyFont: "jost", headingWeight: "regular", headingSize: "lg",
      corners: "sharp", buttons: "square", buttonCase: "upper", buttonSize: "lg", inputStyle: "underline", inputCorners: "sharp", cardAspect: "portrait",
    },
  },
  {
    id: "heritage", name: "Heritage", description: "Maroon and brass with classical capitals, for textiles and crafts.",
    theme: palette("Maroon"),
    style: { ...base, headingFont: "cinzel", bodyFont: "eb-garamond", textSize: "lg", corners: "soft", buttons: "rounded", buttonCase: "upper", inputCorners: "soft" },
  },
  {
    id: "fresh", name: "Fresh", description: "Green, friendly and rounded. Great for food, beauty and wellness.",
    theme: palette("Emerald"),
    style: { ...base, headingFont: "outfit", bodyFont: "work-sans", inputStyle: "filled", inputCorners: "pill" },
  },
  {
    id: "playful", name: "Playful", description: "Bright coral, chunky rounded type and pill buttons.",
    theme: palette("Coral"),
    style: { ...base, headingFont: "nunito", bodyFont: "nunito", headingWeight: "bold", buttonSize: "lg", inputStyle: "filled", inputCorners: "pill" },
  },
  {
    id: "modern", name: "Modern", description: "Clean monochrome grotesk with outline buttons.",
    theme: palette("Mono"),
    style: {
      ...base, headingFont: "space-grotesk", bodyFont: "inter", headingWeight: "bold",
      corners: "sharp", buttons: "square", buttonStyle: "outline", inputStyle: "filled", inputCorners: "sharp", cardAspect: "landscape",
    },
  },
  {
    id: "calm", name: "Calm", description: "Sage and sand, light serif headings, lots of air.",
    theme: palette("Sage"),
    style: { ...base, headingFont: "lora", bodyFont: "manrope", headingWeight: "regular", corners: "soft", buttons: "pill", inputCorners: "pill" },
  },
];

const FEATURED_THEME_ID_SET = new Set<string>(FEATURED_THEME_IDS);

export const featuredStoreThemes = (): StoreThemePreset[] =>
  FEATURED_THEME_IDS.map((id) => STORE_THEMES.find((t) => t.id === id)!);

export const moreStoreThemes = (): StoreThemePreset[] => STORE_THEMES.filter((t) => !FEATURED_THEME_ID_SET.has(t.id));

/** Apply a theme, keeping the merchant's logo, icon, social links, badge and WhatsApp button. */
export function applyStoreTheme(look: StoreLook, preset: StoreThemePreset): StoreLook {
  return { theme: { ...preset.theme }, design: { ...look.design, ...preset.style } };
}

/** The theme the look currently matches exactly, if any. */
export function matchStoreTheme(look: StoreLook): string | undefined {
  return STORE_THEMES.find(
    (t) =>
      (Object.keys(t.theme) as Array<keyof StoreTheme>).every((k) => t.theme[k].toLowerCase() === look.theme[k].toLowerCase()) &&
      (Object.keys(t.style) as Array<keyof ThemeStyle>).every((k) => t.style[k] === look.design[k]),
  )?.id;
}
