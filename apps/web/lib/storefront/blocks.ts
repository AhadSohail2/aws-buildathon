/**
 * Storefront pages are JSON blocks rendered by fixed React sections.
 * Merchants edit settings; they never supply code.
 *
 * Each block type is described once in BLOCK_DEFS (see schema.ts): its
 * fields drive validation (validate.ts), defaults for new sections, and the
 * editor's settings panel. The interfaces below are the typed view the
 * renderer uses; schema.test.ts keeps the two in step.
 */

/** Which theme colour a section uses as its background. */
export type SectionColor = "primary" | "background" | "accent" | "secondary" | "ink" | "card";

/** Vertical breathing room around a section. */
export type SectionSpacing = "none" | "sm" | "md" | "lg";

/** A merchant-uploaded image (pre-sized WebP, see lib/storage.ts). */
export interface ImageRef {
  /** "<tenantId>/<hash>"; served as /media/<key>-<width>.webp */
  key: string;
  width: number;
  height: number;
  alt: string;
  /** Point to keep in view when the image is cropped, % from the left and top (default 50/50). */
  focus?: { x: number; y: number };
  /** Crop in, % (100–300, default 100 = whole image). */
  zoom?: number;
}

/** How an image fills its frame: "original" keeps the photo's own shape. */
export type ImageRatio = "auto" | "original" | "1/1" | "4/5" | "4/3" | "16/9";
export type ImageFit = "cover" | "contain";

export interface Link {
  label: string;
  href: string;
}

/** Icons merchants can pick for feature columns. Rendered from a fixed set. */
export const FEATURE_ICONS = [
  "truck", "banknote", "shield", "refresh", "star", "heart", "gift", "phone", "clock", "leaf", "sparkles", "badge",
  "package", "map-pin", "message", "scissors",
] as const;
export type FeatureIcon = (typeof FEATURE_ICONS)[number];

interface Base {
  id: string;
  visible: boolean;
}

export interface AnnouncementBlock extends Base {
  type: "announcement";
  text: string;
  /** Optional store-relative link for the whole bar. */
  href: string;
  color: SectionColor;
  /** Scroll the message across the bar. */
  marquee: boolean;
}

export interface HeaderBlock extends Base {
  type: "header";
  links: Link[];
  /** Logo on the left with the menu beside it, or logo centred above the menu. */
  layout: "left" | "center";
  sticky: boolean;
  showSearch: boolean;
  color: SectionColor;
}

/** Section height; "full" fills the screen. */
export type SectionHeight = "sm" | "md" | "lg" | "full";

export type HeroLayout = "text-left" | "text-right" | "centered" | "overlay" | "image-only";

export interface HeroBlock extends Base {
  type: "hero";
  eyebrow: string;
  headline: string;
  subheading: string;
  buttonLabel: string;
  buttonHref: string;
  secondaryLabel: string;
  secondaryHref: string;
  layout: HeroLayout;
  color: SectionColor;
  image: ImageRef | null;
  height: SectionHeight;
  /** Darkening over the photo for the overlay layout, 0–80 (%). */
  overlay: number;
  /** Frame for the photo in the side-by-side and centred layouts. */
  imageRatio: ImageRatio;
  imageFit: ImageFit;
}

export type ProductSource = "newest" | "bestsellers" | "sale" | "collection";

/** Section button under a featured product grid. */
export type FeaturedCta = "view-all" | "whatsapp" | "none";

export interface FeaturedCollectionBlock extends Base {
  type: "featured";
  title: string;
  subtitle: string;
  source: ProductSource;
  /** Collection name when source is "collection". */
  collection: string;
  /** Number of products to show. */
  limit: number;
  columns: "2" | "3" | "4";
  layout: "grid" | "carousel";
  /** Button under the heading: view all products, WhatsApp, or none. */
  cta: FeaturedCta;
  /** Show “Only n left” when stock is low (1–5). */
  showStock: boolean;
  /** Show a COD badge on each product card. */
  showCod: boolean;
  color: SectionColor;
  spacing: SectionSpacing;
}

export interface CollectionListBlock extends Base {
  type: "collections";
  title: string;
  /** Empty: every collection in the catalog, pictured with its newest product. */
  items: Array<{ collection: string; label: string; image: ImageRef | null }>;
  columns: "2" | "3" | "4";
  imageRatio: ImageRatio;
  color: SectionColor;
  spacing: SectionSpacing;
}

export interface ImageBannerBlock extends Base {
  type: "banner";
  title: string;
  text: string;
  buttonLabel: string;
  buttonHref: string;
  color: SectionColor;
  image: ImageRef | null;
  align: "left" | "center";
  height: SectionHeight;
  overlay: number;
}

export interface ImageTextBlock extends Base {
  type: "imagetext";
  eyebrow: string;
  title: string;
  /** Safe Markdown subset (see richtext.ts). */
  body: string;
  buttonLabel: string;
  buttonHref: string;
  image: ImageRef | null;
  imageSide: "left" | "right";
  /** Share of the row the photo takes on wider screens. */
  imageWidth: "sm" | "md" | "lg";
  imageRatio: ImageRatio;
  imageFit: ImageFit;
  color: SectionColor;
  spacing: SectionSpacing;
}

export interface FeaturesBlock extends Base {
  type: "features";
  title: string;
  items: Array<{ icon: FeatureIcon; title: string; text: string }>;
  columns: "2" | "3" | "4";
  color: SectionColor;
  spacing: SectionSpacing;
}

/** Ready-made COD trust badges; shipping and WhatsApp read live store settings. */
export interface TrustBlock extends Base {
  type: "trust";
  title: string;
  layout: "strip" | "cards";
  showCod: boolean;
  showShipping: boolean;
  showReturns: boolean;
  showWhatsapp: boolean;
  /** Short returns line when showReturns is on. */
  returnsText: string;
  color: SectionColor;
  spacing: SectionSpacing;
}

export interface ReviewsBlock extends Base {
  type: "reviews";
  title: string;
  reviews: Array<{ name: string; city: string; text: string; rating: number }>;
  color: SectionColor;
  spacing: SectionSpacing;
}

export interface FaqBlock extends Base {
  type: "faq";
  title: string;
  items: Array<{ question: string; answer: string }>;
  color: SectionColor;
  spacing: SectionSpacing;
}

export interface GalleryBlock extends Base {
  type: "gallery";
  title: string;
  images: Array<{ image: ImageRef | null; caption: string; href: string }>;
  columns: "2" | "3" | "4";
  imageRatio: ImageRatio;
  imageFit: ImageFit;
  color: SectionColor;
  spacing: SectionSpacing;
}

export interface CtaBlock extends Base {
  type: "cta";
  title: string;
  text: string;
  buttonLabel: string;
  /** "whatsapp" opens a chat with the store's WhatsApp number from settings. */
  action: "link" | "whatsapp";
  buttonHref: string;
  color: SectionColor;
  spacing: SectionSpacing;
}

export interface RichTextBlock extends Base {
  type: "richtext";
  title: string;
  /** Safe Markdown subset (see richtext.ts). */
  body: string;
  align: "left" | "center";
  width: "narrow" | "wide";
  color: SectionColor;
  spacing: SectionSpacing;
}

export interface SpacerBlock extends Base {
  type: "spacer";
  size: "sm" | "md" | "lg";
  divider: boolean;
  color: SectionColor;
}

export interface FooterBlock extends Base {
  type: "footer";
  /** Short line about the store above the menus. */
  about: string;
  links: Link[];
  /** Copyright / legal line. */
  text: string;
  showSocial: boolean;
  showPayments: boolean;
  color: SectionColor;
}

/** Product page template: the product itself (photos, price, options, add to cart). */
export interface ProductMainBlock extends Base {
  type: "product-main";
  galleryPosition: "left" | "right";
  showBreadcrumbs: boolean;
  showBuyNow: boolean;
  showDelivery: boolean;
  showTrust: boolean;
  showDescription: boolean;
}

/** Product page template: more products from the same collection. */
export interface RelatedProductsBlock extends Base {
  type: "related";
  title: string;
  limit: number;
  columns: "2" | "3" | "4";
  /** Show “Only n left” when stock is low (1–5). */
  showStock: boolean;
  /** Show a COD badge on each product card. */
  showCod: boolean;
  color: SectionColor;
  spacing: SectionSpacing;
}

/** Collection page template: the title, collection tabs and product grid. */
export interface CollectionMainBlock extends Base {
  type: "collection-main";
  showTabs: boolean;
  showToolbar: boolean;
  columns: "2" | "3" | "4";
  /** Show “Only n left” when stock is low (1–5). */
  showStock: boolean;
  /** Show a COD badge on each product card. */
  showCod: boolean;
}

export type Block =
  | AnnouncementBlock
  | HeaderBlock
  | HeroBlock
  | FeaturedCollectionBlock
  | CollectionListBlock
  | ImageBannerBlock
  | ImageTextBlock
  | FeaturesBlock
  | TrustBlock
  | ReviewsBlock
  | FaqBlock
  | GalleryBlock
  | CtaBlock
  | RichTextBlock
  | SpacerBlock
  | FooterBlock
  | ProductMainBlock
  | RelatedProductsBlock
  | CollectionMainBlock;

export type BlockType = Block["type"];
export type BlockOf<T extends BlockType> = Extract<Block, { type: T }>;

export interface StorePage {
  slug: string;
  title: string;
  blocks: Block[];
  /** ISO time of the last save. */
  savedAt: string;
  publishedAt?: string;
}

/** A link to a store page placed in the header or footer menu. */
export type MenuLink = Link;
