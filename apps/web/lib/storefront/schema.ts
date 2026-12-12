import { FEATURE_ICONS, type BlockOf, type BlockType, type SectionColor } from "./blocks";

/**
 * One description per block type: its fields (which drive validation and the
 * editor panel) and the defaults for a newly added section.
 */

export interface Option<V extends string = string> {
  value: V;
  label: string;
}

interface FieldBase {
  key: string;
  label: string;
  hint?: string;
  /** Show only when this returns true for the current value of the block/item. */
  showIf?: (value: Record<string, unknown>) => boolean;
  /** Small heading rendered above this field in the editor. */
  group?: string;
}

export type FieldDef =
  | (FieldBase & { kind: "text"; max: number; multiline?: boolean; rows?: number; placeholder?: string })
  | (FieldBase & { kind: "richtext"; max: number; rows?: number })
  | (FieldBase & { kind: "href"; optional?: boolean })
  | (FieldBase & { kind: "choice"; options: Option[]; display?: "segmented" | "select" })
  | (FieldBase & { kind: "count"; options: number[] })
  | (FieldBase & { kind: "range"; min: number; max: number; step: number; unit?: string })
  | (FieldBase & { kind: "toggle" })
  | (FieldBase & { kind: "color" })
  | (FieldBase & { kind: "image" })
  | (FieldBase & { kind: "icon" })
  | (FieldBase & { kind: "collection" })
  | (FieldBase & {
      kind: "list";
      max: number;
      itemLabel: string;
      /** Field used to name each item in the editor list. */
      titleKey: string;
      fields: FieldDef[];
      item: () => Record<string, unknown>;
    });

export const SECTION_COLORS: SectionColor[] = ["background", "card", "primary", "secondary", "accent", "ink"];

export const SECTION_COLOR_LABELS: Record<SectionColor, string> = {
  background: "Background",
  card: "Light",
  primary: "Primary",
  secondary: "Secondary",
  accent: "Accent",
  ink: "Dark",
};

const color: FieldDef = { kind: "color", key: "color", label: "Colour scheme", group: "Style" };
const spacing: FieldDef = {
  kind: "choice", key: "spacing", label: "Spacing", display: "segmented",
  options: [{ value: "none", label: "None" }, { value: "sm", label: "S" }, { value: "md", label: "M" }, { value: "lg", label: "L" }],
};
const columns: FieldDef = {
  kind: "choice", key: "columns", label: "Columns on desktop", display: "segmented",
  options: [{ value: "2", label: "2" }, { value: "3", label: "3" }, { value: "4", label: "4" }],
};
const height: FieldDef = {
  kind: "choice", key: "height", label: "Height", display: "select",
  options: [{ value: "sm", label: "Small" }, { value: "md", label: "Medium" }, { value: "lg", label: "Large" }, { value: "full", label: "Full screen" }],
};
const RATIOS: Option[] = [
  { value: "original", label: "Original shape" },
  { value: "1/1", label: "Square" },
  { value: "4/5", label: "Portrait (4:5)" },
  { value: "4/3", label: "Landscape (4:3)" },
  { value: "16/9", label: "Wide (16:9)" },
];
const imageRatio = (showIf?: FieldBase["showIf"]): FieldDef => ({
  kind: "choice", key: "imageRatio", label: "Image shape", display: "select", showIf,
  options: [{ value: "auto", label: "Default for this section" }, ...RATIOS],
});
const imageFit = (showIf?: FieldBase["showIf"]): FieldDef => ({
  kind: "choice", key: "imageFit", label: "Image fit", display: "segmented", showIf,
  hint: "Whole image shows the full photo with space around it.",
  options: [{ value: "cover", label: "Fill frame" }, { value: "contain", label: "Whole image" }],
});
const linkFields: FieldDef[] = [
  { kind: "text", key: "label", label: "Label", max: 30 },
  { kind: "href", key: "href", label: "Link" },
];

export interface BlockDef<T extends BlockType = BlockType> {
  type: T;
  label: string;
  description: string;
  /** Pinned, at most one per page: "top" sections stay above, "bottom" below. */
  singleton?: "top" | "bottom";
  /** At most one per page, but free to move (a template's main section). */
  unique?: boolean;
  fields: FieldDef[];
  defaults: () => Omit<BlockOf<T>, "id" | "type" | "visible">;
}

type Defs = { [T in BlockType]: BlockDef<T> };

export const BLOCK_DEFS: Defs = {
  announcement: {
    type: "announcement",
    label: "Announcement bar",
    description: "A thin bar above the header for offers and delivery news.",
    singleton: "top",
    fields: [
      { kind: "text", key: "text", label: "Text", max: 140, multiline: true, rows: 2 },
      { kind: "href", key: "href", label: "Link (optional)", optional: true },
      { kind: "toggle", key: "marquee", label: "Scroll the text" },
      color,
    ],
    defaults: () => ({ text: "Cash on delivery across Pakistan", href: "", color: "primary", marquee: false }),
  },
  header: {
    type: "header",
    label: "Header",
    description: "Your logo, menu, search and bag.",
    singleton: "top",
    fields: [
      {
        kind: "list", key: "links", label: "Menu links", itemLabel: "link", titleKey: "label", max: 8, fields: linkFields,
        item: () => ({ label: "Shop all", href: "/collections/all" }),
        hint: "Store pages you add to the header menu appear after these.",
      },
      {
        kind: "choice", key: "layout", label: "Logo position", display: "segmented", group: "Layout",
        options: [{ value: "left", label: "Left" }, { value: "center", label: "Centre" }],
      },
      { kind: "toggle", key: "sticky", label: "Stick to the top while scrolling" },
      { kind: "toggle", key: "showSearch", label: "Show search" },
      color,
    ],
    defaults: () => ({
      links: [{ label: "Shop all", href: "/collections/all" }], layout: "left", sticky: true, showSearch: true, color: "background",
    }),
  },
  hero: {
    type: "hero",
    label: "Hero",
    description: "A big welcome with a headline, photo and button.",
    fields: [
      { kind: "text", key: "eyebrow", label: "Small text above", max: 60 },
      { kind: "text", key: "headline", label: "Headline", max: 120, multiline: true, rows: 2 },
      { kind: "text", key: "subheading", label: "Subheading", max: 240, multiline: true, rows: 2 },
      { kind: "text", key: "buttonLabel", label: "Button label", max: 30, group: "Buttons" },
      { kind: "href", key: "buttonHref", label: "Button link" },
      { kind: "text", key: "secondaryLabel", label: "Second button label", max: 30, hint: "Leave empty to hide it." },
      { kind: "href", key: "secondaryHref", label: "Second button link", optional: true, showIf: (b) => Boolean(b.secondaryLabel) },
      { kind: "image", key: "image", label: "Image", group: "Image & layout" },
      {
        kind: "choice", key: "layout", label: "Layout", display: "select",
        options: [
          { value: "text-left", label: "Text left, image right" },
          { value: "text-right", label: "Image left, text right" },
          { value: "centered", label: "Centred" },
          { value: "overlay", label: "Text over full-width image" },
          { value: "image-only", label: "Image only" },
        ],
      },
      height,
      { kind: "range", key: "overlay", label: "Image darkening", min: 0, max: 80, step: 5, unit: "%", showIf: (b) => b.layout === "overlay" },
      imageRatio((b) => Boolean(b.image) && b.layout !== "overlay" && b.layout !== "image-only"),
      imageFit((b) => Boolean(b.image) && b.layout !== "overlay" && b.layout !== "image-only"),
      color,
    ],
    defaults: () => ({
      eyebrow: "New collection", headline: "Made for you.", subheading: "Order online, pay the rider when it arrives.",
      buttonLabel: "Shop now", buttonHref: "/collections/all", secondaryLabel: "", secondaryHref: "",
      layout: "text-left", color: "primary", image: null, height: "md", overlay: 35, imageRatio: "auto", imageFit: "cover",
    }),
  },
  featured: {
    type: "featured",
    label: "Featured products",
    description: "A grid or row of products: newest, bestsellers, on sale or a collection.",
    fields: [
      { kind: "text", key: "title", label: "Title", max: 60 },
      { kind: "text", key: "subtitle", label: "Subtitle", max: 160 },
      {
        kind: "choice", key: "source", label: "Products", display: "select", group: "Products",
        options: [
          { value: "newest", label: "Newest" },
          { value: "bestsellers", label: "Bestsellers" },
          { value: "sale", label: "On sale" },
          { value: "collection", label: "From a collection" },
        ],
      },
      { kind: "collection", key: "collection", label: "Collection", showIf: (b) => b.source === "collection" },
      { kind: "count", key: "limit", label: "How many", options: [2, 3, 4, 6, 8, 12] },
      {
        kind: "choice", key: "layout", label: "Layout", display: "segmented", group: "Layout",
        options: [{ value: "grid", label: "Grid" }, { value: "carousel", label: "Swipe row" }],
      },
      columns,
      {
        kind: "choice", key: "cta", label: "Section button", display: "select", group: "Products",
        options: [
          { value: "view-all", label: "View all" },
          { value: "whatsapp", label: "WhatsApp chat" },
          { value: "none", label: "None" },
        ],
      },
      { kind: "toggle", key: "showStock", label: "Show stock left when low", group: "Badges" },
      { kind: "toggle", key: "showCod", label: "Show COD badge on products", group: "Badges" },
      color,
      spacing,
    ],
    defaults: () => ({
      title: "New this week", subtitle: "", source: "newest", collection: "", limit: 4, columns: "4", layout: "grid",
      cta: "view-all", showStock: false, showCod: false, color: "background", spacing: "md",
    }),
  },
  collections: {
    type: "collections",
    label: "Collection list",
    description: "Tiles that link to your collections.",
    fields: [
      { kind: "text", key: "title", label: "Title", max: 60 },
      {
        kind: "list", key: "items", label: "Collections", itemLabel: "collection", titleKey: "label", max: 12,
        hint: "Leave empty to show every collection automatically.",
        fields: [
          { kind: "collection", key: "collection", label: "Collection" },
          { kind: "text", key: "label", label: "Label", max: 40, hint: "Defaults to the collection name." },
          { kind: "image", key: "image", label: "Image", hint: "Defaults to the newest product photo." },
        ],
        item: () => ({ collection: "", label: "", image: null }),
      },
      columns,
      imageRatio(),
      color,
      spacing,
    ],
    defaults: () => ({ title: "Shop by collection", items: [], columns: "3", imageRatio: "auto", color: "background", spacing: "md" }),
  },
  banner: {
    type: "banner",
    label: "Image banner",
    description: "A full-width photo or colour panel with a message.",
    fields: [
      { kind: "text", key: "title", label: "Title", max: 80 },
      { kind: "text", key: "text", label: "Text", max: 240, multiline: true, rows: 3 },
      { kind: "text", key: "buttonLabel", label: "Button label", max: 30, hint: "Leave empty to hide the button." },
      { kind: "href", key: "buttonHref", label: "Button link", showIf: (b) => Boolean(b.buttonLabel) },
      { kind: "image", key: "image", label: "Background image", group: "Image & layout" },
      { kind: "range", key: "overlay", label: "Image darkening", min: 0, max: 80, step: 5, unit: "%", showIf: (b) => Boolean(b.image) },
      {
        kind: "choice", key: "align", label: "Text alignment", display: "segmented",
        options: [{ value: "left", label: "Left" }, { value: "center", label: "Centre" }],
      },
      height,
      color,
    ],
    defaults: () => ({
      title: "A short story", text: "Tell customers what makes you different.", buttonLabel: "", buttonHref: "/collections/all",
      color: "secondary", image: null, align: "left", height: "sm", overlay: 40,
    }),
  },
  imagetext: {
    type: "imagetext",
    label: "Image with text",
    description: "A photo beside a story, with an optional button.",
    fields: [
      { kind: "text", key: "eyebrow", label: "Small text above", max: 60 },
      { kind: "text", key: "title", label: "Title", max: 100 },
      { kind: "richtext", key: "body", label: "Text", max: 2000, rows: 6 },
      { kind: "text", key: "buttonLabel", label: "Button label", max: 30, hint: "Leave empty to hide the button." },
      { kind: "href", key: "buttonHref", label: "Button link", showIf: (b) => Boolean(b.buttonLabel) },
      { kind: "image", key: "image", label: "Image", group: "Image & layout" },
      {
        kind: "choice", key: "imageSide", label: "Image on the", display: "segmented",
        options: [{ value: "left", label: "Left" }, { value: "right", label: "Right" }],
      },
      {
        kind: "choice", key: "imageWidth", label: "Image size", display: "segmented",
        options: [{ value: "sm", label: "Small" }, { value: "md", label: "Half" }, { value: "lg", label: "Large" }],
      },
      imageRatio(),
      imageFit((b) => Boolean(b.image)),
      color,
      spacing,
    ],
    defaults: () => ({
      eyebrow: "Our story", title: "Made by hand, checked twice",
      body: "Every piece is made in our own workshop and checked before it leaves. Tell customers who you are and why you started.",
      buttonLabel: "Read more", buttonHref: "/pages/about", image: null, imageSide: "left",
      imageWidth: "md", imageRatio: "auto", imageFit: "cover", color: "background", spacing: "md",
    }),
  },
  features: {
    type: "features",
    label: "Why buy from us",
    description: "Icons with short reasons to trust you: delivery, COD, returns.",
    fields: [
      { kind: "text", key: "title", label: "Title", max: 60, hint: "Leave empty to hide it." },
      {
        kind: "list", key: "items", label: "Columns", itemLabel: "column", titleKey: "title", max: 8,
        fields: [
          { kind: "icon", key: "icon", label: "Icon" },
          { kind: "text", key: "title", label: "Title", max: 40 },
          { kind: "text", key: "text", label: "Text", max: 160, multiline: true, rows: 2 },
        ],
        item: () => ({ icon: "star", title: "Another reason", text: "A short line customers care about." }),
      },
      columns,
      color,
      spacing,
    ],
    defaults: () => ({
      title: "",
      items: [
        { icon: "banknote", title: "Cash on delivery", text: "Pay the rider when your parcel arrives." },
        { icon: "truck", title: "Delivery in 2–5 days", text: "To every city in Pakistan." },
        { icon: "refresh", title: "Easy exchanges", text: "Not right? Exchange within 7 days." },
      ],
      columns: "3", color: "card", spacing: "md",
    }),
  },
  trust: {
    type: "trust",
    label: "Trust badges",
    description: "COD, free shipping, returns and WhatsApp — copy that stays true to your store settings.",
    fields: [
      { kind: "text", key: "title", label: "Title", max: 60, hint: "Leave empty to hide it." },
      {
        kind: "choice", key: "layout", label: "Layout", display: "segmented",
        options: [{ value: "strip", label: "Strip" }, { value: "cards", label: "Cards" }],
      },
      { kind: "toggle", key: "showCod", label: "Cash on delivery", group: "Badges" },
      { kind: "toggle", key: "showShipping", label: "Shipping (from Settings → Store)", group: "Badges" },
      { kind: "toggle", key: "showReturns", label: "Easy returns", group: "Badges" },
      {
        kind: "text", key: "returnsText", label: "Returns text", max: 80,
        showIf: (b) => Boolean(b.showReturns),
        hint: "Shown when Easy returns is on.",
      },
      { kind: "toggle", key: "showWhatsapp", label: "WhatsApp support", group: "Badges" },
      color,
      spacing,
    ],
    defaults: () => ({
      title: "",
      layout: "strip",
      showCod: true,
      showShipping: true,
      showReturns: true,
      showWhatsapp: true,
      returnsText: "Easy exchanges within 7 days",
      color: "card",
      spacing: "sm",
    }),
  },
  reviews: {
    type: "reviews",
    label: "Customer reviews",
    description: "Quotes from happy customers with star ratings.",
    fields: [
      { kind: "text", key: "title", label: "Title", max: 60 },
      {
        kind: "list", key: "reviews", label: "Reviews", itemLabel: "review", titleKey: "name", max: 12,
        fields: [
          { kind: "text", key: "name", label: "Name", max: 40 },
          { kind: "text", key: "city", label: "City", max: 40 },
          { kind: "text", key: "text", label: "Review", max: 280, multiline: true, rows: 3 },
          { kind: "count", key: "rating", label: "Stars", options: [1, 2, 3, 4, 5] },
        ],
        item: () => ({ name: "Customer", city: "Lahore", text: "Lovely quality, arrived quickly.", rating: 5 }),
      },
      color,
      spacing,
    ],
    defaults: () => ({
      title: "What customers say",
      reviews: [
        { name: "Hira", city: "Lahore", text: "Arrived in two days and I paid the rider at the door.", rating: 5 },
        { name: "Usman", city: "Karachi", text: "Exactly like the photos. Ordering again.", rating: 5 },
        { name: "Ayesha", city: "Islamabad", text: "Beautiful finishing and helpful WhatsApp updates.", rating: 5 },
      ],
      color: "background", spacing: "md",
    }),
  },
  faq: {
    type: "faq",
    label: "FAQ",
    description: "Questions and answers customers can open one at a time.",
    fields: [
      { kind: "text", key: "title", label: "Title", max: 60 },
      {
        kind: "list", key: "items", label: "Questions", itemLabel: "question", titleKey: "question", max: 20,
        fields: [
          { kind: "text", key: "question", label: "Question", max: 140 },
          { kind: "richtext", key: "answer", label: "Answer", max: 1200, rows: 4 },
        ],
        item: () => ({ question: "A new question?", answer: "The answer." }),
      },
      color,
      spacing,
    ],
    defaults: () => ({
      title: "Questions, answered",
      items: [
        { question: "How do I pay?", answer: "Cash on delivery. Pay the rider when your parcel arrives." },
        { question: "How long does delivery take?", answer: "2–3 days to major cities, 3–5 days elsewhere." },
        { question: "Can I exchange an item?", answer: "Yes, within 7 days if it is unused and has its tags." },
      ],
      color: "background", spacing: "md",
    }),
  },
  gallery: {
    type: "gallery",
    label: "Image gallery",
    description: "A grid of photos, each with an optional caption and link.",
    fields: [
      { kind: "text", key: "title", label: "Title", max: 60, hint: "Leave empty to hide it." },
      {
        kind: "list", key: "images", label: "Photos", itemLabel: "photo", titleKey: "caption", max: 12,
        fields: [
          { kind: "image", key: "image", label: "Photo" },
          { kind: "text", key: "caption", label: "Caption", max: 80 },
          { kind: "href", key: "href", label: "Link (optional)", optional: true },
        ],
        item: () => ({ image: null, caption: "", href: "" }),
      },
      columns,
      imageRatio(),
      imageFit(),
      color,
      spacing,
    ],
    defaults: () => ({
      title: "From our workshop",
      images: [{ image: null, caption: "", href: "" }, { image: null, caption: "", href: "" }, { image: null, caption: "", href: "" }],
      columns: "3", imageRatio: "auto", imageFit: "cover", color: "background", spacing: "md",
    }),
  },
  cta: {
    type: "cta",
    label: "Call to action",
    description: "A focused message with one button, e.g. order on WhatsApp.",
    fields: [
      { kind: "text", key: "title", label: "Title", max: 80 },
      { kind: "text", key: "text", label: "Text", max: 240, multiline: true, rows: 2 },
      { kind: "text", key: "buttonLabel", label: "Button label", max: 30 },
      {
        kind: "choice", key: "action", label: "Button opens", display: "segmented",
        options: [{ value: "link", label: "A link" }, { value: "whatsapp", label: "WhatsApp chat" }],
        hint: "WhatsApp uses the number in Settings → Store.",
      },
      { kind: "href", key: "buttonHref", label: "Button link", showIf: (b) => b.action === "link" },
      color,
      spacing,
    ],
    defaults: () => ({
      title: "Questions before you order?", text: "Message us on WhatsApp and we’ll reply within the hour.",
      buttonLabel: "Chat on WhatsApp", action: "whatsapp", buttonHref: "/", color: "accent", spacing: "md",
    }),
  },
  richtext: {
    type: "richtext",
    label: "Rich text",
    description: "Headings, paragraphs, lists and links.",
    fields: [
      { kind: "text", key: "title", label: "Title", max: 120 },
      { kind: "richtext", key: "body", label: "Text", max: 20_000, rows: 10 },
      {
        kind: "choice", key: "align", label: "Alignment", display: "segmented", group: "Layout",
        options: [{ value: "left", label: "Left" }, { value: "center", label: "Centre" }],
      },
      {
        kind: "choice", key: "width", label: "Width", display: "segmented",
        options: [{ value: "narrow", label: "Narrow" }, { value: "wide", label: "Wide" }],
      },
      color,
      spacing,
    ],
    defaults: () => ({
      title: "Our story", body: "Tell customers who you are and what you make.", align: "left", width: "narrow",
      color: "background", spacing: "md",
    }),
  },
  spacer: {
    type: "spacer",
    label: "Spacer",
    description: "Empty space, with an optional line, between sections.",
    fields: [
      {
        kind: "choice", key: "size", label: "Size", display: "segmented",
        options: [{ value: "sm", label: "Small" }, { value: "md", label: "Medium" }, { value: "lg", label: "Large" }],
      },
      { kind: "toggle", key: "divider", label: "Show a line" },
      color,
    ],
    defaults: () => ({ size: "md", divider: false, color: "background" }),
  },
  footer: {
    type: "footer",
    label: "Footer",
    description: "About line, links, social profiles and copyright.",
    singleton: "bottom",
    fields: [
      { kind: "text", key: "about", label: "About the store", max: 240, multiline: true, rows: 3 },
      {
        kind: "list", key: "links", label: "Links", itemLabel: "link", titleKey: "label", max: 8, fields: linkFields,
        item: () => ({ label: "Shop all", href: "/collections/all" }),
        hint: "Store pages you add to the footer menu appear after these.",
      },
      { kind: "text", key: "text", label: "Copyright line", max: 140 },
      { kind: "toggle", key: "showSocial", label: "Show social links", hint: "Set them in Theme → Social." },
      { kind: "toggle", key: "showPayments", label: "Show “Cash on delivery” badge" },
      color,
    ],
    defaults: () => ({ about: "", links: [], text: "© Your store", showSocial: true, showPayments: true, color: "background" }),
  },
  "product-main": {
    type: "product-main",
    label: "Product details",
    description: "Photos, price, colours and sizes, add to cart. Shows the product being viewed.",
    unique: true,
    fields: [
      {
        kind: "choice", key: "galleryPosition", label: "Photos on the", display: "segmented", hint: "On phones photos are always on top.",
        options: [{ value: "left", label: "Left" }, { value: "right", label: "Right" }],
      },
      { kind: "toggle", key: "showBreadcrumbs", label: "Breadcrumbs (Home / Collection)", group: "Show" },
      { kind: "toggle", key: "showBuyNow", label: "“Buy now” button" },
      { kind: "toggle", key: "showDelivery", label: "Delivery estimate by city" },
      { kind: "toggle", key: "showTrust", label: "Cash on delivery and exchange badges" },
      { kind: "toggle", key: "showDescription", label: "Description" },
    ],
    defaults: () => ({
      galleryPosition: "left", showBreadcrumbs: true, showBuyNow: true, showDelivery: true, showTrust: true, showDescription: true,
    }),
  },
  related: {
    type: "related",
    label: "Related products",
    description: "More from the same collection, then your newest products.",
    unique: true,
    fields: [
      { kind: "text", key: "title", label: "Title", max: 60 },
      { kind: "count", key: "limit", label: "How many", options: [2, 3, 4, 6, 8] },
      columns,
      { kind: "toggle", key: "showStock", label: "Show stock left when low", group: "Badges" },
      { kind: "toggle", key: "showCod", label: "Show COD badge on products", group: "Badges" },
      color,
      spacing,
    ],
    defaults: () => ({
      title: "You may also like", limit: 4, columns: "4", showStock: false, showCod: false, color: "background", spacing: "md",
    }),
  },
  "collection-main": {
    type: "collection-main",
    label: "Product grid",
    description: "The collection’s title and products. Shows the collection being viewed.",
    unique: true,
    fields: [
      { kind: "toggle", key: "showTabs", label: "Tabs for your other collections" },
      { kind: "toggle", key: "showToolbar", label: "Sort and “in stock only” filter" },
      columns,
      { kind: "toggle", key: "showStock", label: "Show stock left when low", group: "Badges" },
      { kind: "toggle", key: "showCod", label: "Show COD badge on products", group: "Badges" },
    ],
    defaults: () => ({ showTabs: true, showToolbar: true, columns: "4", showStock: false, showCod: false }),
  },
};

// ------------------------------------------------------------ pages

/**
 * Every editable page is one of these. Home owns the store's header and
 * footer; content pages (About, Returns…) are free-form; the product and
 * collection templates wrap one required "main" section that shows the
 * product or collection being viewed.
 */
export type PageKind = "home" | "content" | "product" | "collection";

export const TEMPLATE_SLUGS = { product: "template-product", collection: "template-collection" } as const;

export const PAGE_KIND_LABELS: Record<PageKind, string> = {
  home: "Home page",
  content: "Page",
  product: "Product page",
  collection: "Collection page",
};

const GENERAL: BlockType[] = [
  "hero", "featured", "collections", "banner", "imagetext", "features", "trust", "reviews", "faq", "gallery", "cta", "richtext", "spacer",
];

/** Section types merchants can add on each kind of page, in picker order. */
export const ADDABLE_BY_KIND: Record<PageKind, BlockType[]> = {
  home: [...GENERAL, "announcement", "header", "footer"],
  content: GENERAL,
  product: ["related", ...GENERAL],
  collection: GENERAL,
};

/** The section a template can't do without. */
export const REQUIRED_BY_KIND: Partial<Record<PageKind, BlockType>> = {
  product: "product-main",
  collection: "collection-main",
};

/** Which kind of page a stored row is. */
export function pageKindOf(slug: string, storedKind?: string | null): PageKind {
  if (slug === TEMPLATE_SLUGS.product) return "product";
  if (slug === TEMPLATE_SLUGS.collection) return "collection";
  return storedKind === "content" ? "content" : "home";
}

/** Home's sections plus everything addable anywhere (for tests and the picker). */
export const ADDABLE: BlockType[] = ADDABLE_BY_KIND.home;

export const ICON_OPTIONS = FEATURE_ICONS;

export function blockLabel(type: BlockType): string {
  return BLOCK_DEFS[type].label;
}

let counter = 0;
/** A short unique id for a new block (letters, digits, dashes). */
export function newBlockId(): string {
  counter = (counter + 1) % 1000;
  return `b-${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function createBlock<T extends BlockType>(type: T): BlockOf<T> {
  return { id: newBlockId(), type, visible: true, ...BLOCK_DEFS[type].defaults() } as BlockOf<T>;
}
