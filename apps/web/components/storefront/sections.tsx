import { cx, formatMoney } from "@crackastore/ui";
import {
  BadgeCheck,
  Banknote,
  ChevronDown,
  Clock,
  Gift,
  Heart,
  Leaf,
  MapPin,
  Menu,
  MessageCircle,
  Package,
  Phone,
  RefreshCw,
  Scissors,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  X,
} from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { Product } from "@/lib/data/types";
import type {
  Block,
  BlockOf,
  FeatureIcon,
  ImageFit,
  ImageRatio,
  ImageRef,
  MenuLink,
  SectionColor,
  SectionSpacing,
} from "@/lib/storefront/blocks";
import { collectionSlug, collectionsOf, productsFor, sourceHref, whatsappHref } from "@/lib/storefront/catalog";
import { DEFAULT_DESIGN, type StoreDesign, type StoreLook } from "@/lib/storefront/design";
import { isExternalHref } from "@/lib/storefront/validate";
import { t, type Locale } from "@/lib/i18n/messages";
import { ProductMedia } from "../product-media";
import { ArchArt, StripeArt } from "../stripe-art";
import { BagCount } from "./bag-count";
import { ProductCard } from "./product-card";
import { ProductGrid } from "./product-grid";
import { ProductView } from "./product-view";
import { RichText } from "./rich-text";
import { storeButtonClass } from "./store-button";
import { SocialIcon, SOCIAL_LABELS } from "./social-icons";

export { ProductCard } from "./product-card";
export { storeButtonClass } from "./store-button";

/**
 * Fixed React sections for JSON blocks. Pure rendering (no hooks) so the
 * same code renders the live storefront (server) and the editor preview
 * (client). Layout responds to the container, not the viewport, so the
 * editor's device toggle shows the real mobile, tablet and desktop layouts.
 *
 * Breakpoints (container width): phone < @2xl ≤ tablet < @4xl ≤ desktop.
 */

export const surface: Record<SectionColor, string> = {
  primary: "bg-store-primary text-store-on-primary",
  background: "bg-store-bg text-ink",
  accent: "bg-store-accent text-ink",
  secondary: "bg-store-secondary text-store-on-primary",
  ink: "bg-ink text-paper",
  card: "bg-card text-ink",
};

export const isDark = (c: SectionColor) => c === "primary" || c === "secondary" || c === "ink";

export function sectionColorValue(color: SectionColor, theme: StoreLook["theme"]): string {
  return { primary: theme.primary, background: theme.background, accent: theme.accent, secondary: theme.secondary, ink: "#14201B", card: "#FFFCF5" }[color];
}

const pad: Record<SectionSpacing, string> = {
  none: "py-0",
  sm: "py-6 @3xl:py-8",
  md: "py-10 @3xl:py-14",
  lg: "py-14 @3xl:py-24",
};

const gridCols: Record<"2" | "3" | "4", string> = {
  "2": "grid-cols-2",
  "3": "grid-cols-2 @3xl:grid-cols-3",
  "4": "grid-cols-2 @3xl:grid-cols-3 @5xl:grid-cols-4",
};



export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mx-auto w-full max-w-7xl px-5 @3xl:px-8", className)}>{children}</div>;
}

/** Link that opens other sites in a new tab and keeps store links in-app. */
export function SmartLink({ href, className, children, ...rest }: { href: string; className?: string; children: ReactNode; "aria-label"?: string }) {
  if (isExternalHref(href)) {
    const web = href.startsWith("https://");
    return (
      <a href={href} className={className} {...(web ? { target: "_blank", rel: "noopener noreferrer" } : {})} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className} {...rest}>
      {children}
    </Link>
  );
}

/**
 * A merchant upload, served pre-sized (no optimizer). The merchant's crop
 * (focus point and zoom) applies when the image fills its frame; zooming
 * wraps the image in a clipping frame that takes the className.
 */
export function StoreImage({
  image,
  alt,
  sizes = "100vw",
  className,
  priority,
  style,
  fit = "cover",
}: {
  image: ImageRef;
  alt?: string;
  sizes?: string;
  className?: string;
  priority?: boolean;
  style?: CSSProperties;
  fit?: ImageFit;
}) {
  const position = image.focus ? `${image.focus.x}% ${image.focus.y}%` : undefined;
  const zoom = fit === "cover" && image.zoom && image.zoom > 100 ? image.zoom / 100 : 1;
  const img = (
    // eslint-disable-next-line @next/next/no-img-element -- merchant images are resized on upload
    <img
      src={`/media/${image.key}-1200.webp`}
      srcSet={`/media/${image.key}-400.webp 400w, /media/${image.key}-800.webp 800w, /media/${image.key}-1200.webp 1200w`}
      sizes={sizes}
      alt={alt ?? image.alt}
      width={image.width}
      height={image.height}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className={cx(fit === "contain" ? "object-contain" : "object-cover", zoom > 1 ? "size-full" : className)}
      style={zoom > 1 ? { objectPosition: position, transform: `scale(${zoom})`, transformOrigin: position ?? "50% 50%" } : { ...style, objectPosition: position }}
    />
  );
  if (zoom === 1) return img;
  return (
    <span className={cx("block overflow-hidden", className)} style={style}>
      {img}
    </span>
  );
}

const RATIO_CLASS: Record<Exclude<ImageRatio, "auto" | "original">, string> = {
  "1/1": "aspect-square",
  "4/5": "aspect-[4/5]",
  "4/3": "aspect-[4/3]",
  "16/9": "aspect-video",
};

/** The frame for a section image: the merchant's shape, or the section's default. */
export function imageFrame(ratio: ImageRatio, image: ImageRef | null, fallback: string): { className: string; style?: CSSProperties } {
  if (ratio === "auto") return { className: fallback };
  if (ratio === "original") return image ? { className: "", style: { aspectRatio: `${image.width} / ${image.height}` } } : { className: fallback };
  return { className: RATIO_CLASS[ratio] };
}

export function StoreWordmark({ brand, className }: { brand: string; className?: string }) {
  return <span className={cx("font-display font-semibold tracking-display text-current italic", className)}>{brand}</span>;
}

/** The logo at the merchant's phone and desktop heights, or the store name. */
export function StoreLogo({ brand, design, className, wordmark }: { brand: string; design: StoreDesign; className?: string; wordmark?: boolean }) {
  if (design.logo && !wordmark) {
    return (
      <StoreImage
        image={design.logo}
        alt={brand}
        sizes="240px"
        priority
        fit="contain"
        className={cx("h-(--store-logo-h-sm,30px) w-auto max-w-40 @3xl:h-(--store-logo-h,36px) @3xl:max-w-60", className)}
      />
    );
  }
  return <StoreWordmark brand={brand} className={cx("text-title @3xl:text-heading", className)} />;
}

// ------------------------------------------------------------ blocks

/** What a template's main section shows: the product or collection being viewed. */
export interface PageData {
  host?: string;
  cities?: string[];
  product?: Product;
  collection?: { slug: string; title: string; products: Product[]; tabs: Array<{ slug: string; label: string }> };
}

export interface StoreBlocksProps {
  blocks: Block[];
  products: Product[];
  look: StoreLook;
  brand: string;
  /** Store pages linked from the header and footer. */
  menu?: { header: MenuLink[]; footer: MenuLink[] };
  locale?: Locale;
  /** Store WhatsApp number from settings, for WhatsApp buttons. */
  whatsapp?: string | null;
  /** Delivery fee and free-shipping threshold from Settings → Store. */
  delivery?: { fee: number; freeOver: number } | null;
  /** Product and collection templates. */
  page?: PageData;
  /** Editor only: highlight and select blocks; content is inert. */
  selectedId?: string;
  onSelect?: (id: string) => void;
  /** Editor only: floating actions on the selected section. */
  toolbar?: (block: Block) => ReactNode;
}

interface Ctx {
  products: Product[];
  look: StoreLook;
  design: StoreDesign;
  brand: string;
  locale: Locale;
  menu: { header: MenuLink[]; footer: MenuLink[] };
  whatsapp: string | null;
  delivery: { fee: number; freeOver: number } | null;
  editing: boolean;
  /** First visible block: its image loads eagerly. */
  first: boolean;
  page: PageData;
}

export function StoreBlocks({
  blocks,
  products,
  look,
  brand,
  menu,
  locale = "en",
  whatsapp = null,
  delivery = null,
  page = {},
  selectedId,
  onSelect,
  toolbar,
}: StoreBlocksProps) {
  const editing = Boolean(onSelect);
  const visible = blocks.filter((b) => b.visible);
  const firstContent = visible.find((b) => b.type !== "announcement" && b.type !== "header");

  return (
    <div className="@container bg-store-bg text-ink">
      {visible.map((block) => {
        const ctx: Ctx = {
          products, look, design: look.design ?? DEFAULT_DESIGN, brand, locale, whatsapp, delivery,
          menu: menu ?? { header: [], footer: [] }, editing, first: block.id === firstContent?.id, page,
        };
        const content = renderBlock(block, ctx);
        if (!editing) return content ? <div key={block.id} className="contents">{content}</div> : null;
        const selected = block.id === selectedId;
        // Thin chrome: sit the toolbar just under the bar so it isn't clipped
        // by the mockup and doesn't cover logo, search or bag.
        const toolbarBelow = block.type === "announcement" || block.type === "header";
        return (
          <div
            key={block.id}
            data-block-id={block.id}
            onClick={() => onSelect?.(block.id)}
            className={cx(
              "relative cursor-pointer",
              // Sticky only on the live store — in the editor it covers the
              // announcement and clips the section toolbar.
              !editing && block.type === "header" && (block as BlockOf<"header">).sticky && "sticky top-0 z-30",
            )}
          >
            {/* Inert: links, forms and menus in the preview never navigate; clicks select the section. */}
            <div inert>{content ?? <EmptyPreview label={block.type} />}</div>
            <div
              aria-hidden
              className={cx(
                "pointer-events-none absolute inset-0 z-10 outline-offset-[-2px]",
                selected ? "outline-2 outline-gold" : "outline-gold/60 hover:outline-2",
              )}
            />
            {selected && toolbar ? (
              <div className={cx("absolute z-20", toolbarBelow ? "end-2 top-full mt-1" : "end-2 top-2")}>
                {toolbar(block)}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function EmptyPreview({ label }: { label: string }) {
  return <p className="px-5 py-6 text-center text-sm text-mute">This {label} section has nothing to show yet.</p>;
}

function Section({ color, spacing, children, className, id }: { color: SectionColor; spacing: SectionSpacing; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cx(surface[color], pad[spacing], className)}>
      {children}
    </section>
  );
}

function SectionHeading({ title, subtitle, action, center }: { title: string; subtitle?: string; action?: ReactNode; center?: boolean }) {
  if (!title && !subtitle && !action) return null;
  return (
    <div className={cx("mb-6 flex gap-x-6 gap-y-2 @3xl:mb-8", center ? "flex-col items-center text-center" : "flex-wrap items-end justify-between")}>
      <div className={cx("min-w-0", center && "max-w-2xl")}>
        {title ? <h2 dir="auto" className="font-display text-title font-semibold tracking-display @3xl:text-heading">{title}</h2> : null}
        {subtitle ? <p dir="auto" className="mt-1.5 text-md opacity-75">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

const ICONS: Record<FeatureIcon, typeof Truck> = {
  truck: Truck, banknote: Banknote, shield: ShieldCheck, refresh: RefreshCw, star: Star, heart: Heart, gift: Gift, phone: Phone,
  clock: Clock, leaf: Leaf, sparkles: Sparkles, badge: BadgeCheck, package: Package, "map-pin": MapPin, message: MessageCircle,
  scissors: Scissors,
};

export function FeatureIconGlyph({ icon, className }: { icon: FeatureIcon; className?: string }) {
  const Icon = ICONS[icon] ?? Star;
  return <Icon aria-hidden className={className} />;
}

const heroHeight = {
  sm: "min-h-72 @3xl:min-h-80",
  md: "min-h-96 @3xl:min-h-[30rem]",
  lg: "min-h-[28rem] @3xl:min-h-[40rem]",
  full: "min-h-[85svh] @3xl:min-h-[calc(100svh-4rem)]",
};
/** Full-screen sections that are not photo overlays centre their content in the screen height. */
const fullScreen = "flex min-h-[85svh] flex-col justify-center @3xl:min-h-[calc(100svh-4rem)]";

function renderBlock(block: Block, ctx: Ctx): ReactNode {
  switch (block.type) {
    case "announcement":
      return <Announcement block={block} />;
    case "header":
      return <Header block={block} ctx={ctx} />;
    case "hero":
      return <Hero block={block} ctx={ctx} />;
    case "featured":
      return <Featured block={block} ctx={ctx} />;
    case "collections":
      return <Collections block={block} ctx={ctx} />;
    case "banner":
      return <Banner block={block} ctx={ctx} />;
    case "imagetext":
      return <ImageText block={block} ctx={ctx} />;
    case "features":
      return <Features block={block} />;
    case "trust":
      return <Trust block={block} ctx={ctx} />;
    case "reviews":
      return <Reviews block={block} />;
    case "faq":
      return <Faq block={block} />;
    case "gallery":
      return <Gallery block={block} ctx={ctx} />;
    case "cta":
      return <Cta block={block} ctx={ctx} />;
    case "richtext":
      return (
        <Section color={block.color} spacing={block.spacing}>
          <Container className={cx(block.width === "narrow" ? "max-w-3xl" : "max-w-5xl", block.align === "center" && "text-center")}>
            {block.title ? <h2 dir="auto" className="mb-4 font-display text-heading font-semibold tracking-display">{block.title}</h2> : null}
            <RichText source={block.body} className={cx(isDark(block.color) && "[&_a]:text-current")} />
          </Container>
        </Section>
      );
    case "spacer":
      return (
        <div aria-hidden className={cx(surface[block.color], { sm: "py-4", md: "py-8", lg: "py-14" }[block.size])}>
          {block.divider ? (
            <Container>
              <hr className="border-current/15" />
            </Container>
          ) : null}
        </div>
      );
    case "footer":
      return <Footer block={block} ctx={ctx} />;
    case "product-main":
      return ctx.page.product ? (
        <ProductView host={ctx.page.host ?? ""} product={ctx.page.product} cities={ctx.page.cities ?? []} locale={ctx.locale} settings={block} preview={ctx.editing} />
      ) : ctx.editing ? (
        <Placeholder text="Product details appear here. Add an active product to preview them." />
      ) : null;
    case "related":
      return <Related block={block} ctx={ctx} />;
    case "collection-main":
      return <CollectionMain block={block} ctx={ctx} />;
  }
}

function Placeholder({ text }: { text: string }) {
  return (
    <Container className="py-16">
      <p className="rounded-row border border-dashed border-current/25 px-4 py-10 text-center text-sm opacity-75">{text}</p>
    </Container>
  );
}

function Related({ block, ctx }: { block: BlockOf<"related">; ctx: Ctx }) {
  const current = ctx.page.product;
  const others = ctx.products.filter((p) => p.status === "active" && p.id !== current?.id);
  const slug = current ? collectionSlug(current.collection) : "";
  const same = slug ? others.filter((p) => collectionSlug(p.collection) === slug) : [];
  const items = [...same, ...others.filter((p) => !same.includes(p))].slice(0, block.limit);
  if (!items.length) return ctx.editing ? <Placeholder text="Related products appear here once you have more than one product." /> : null;
  return (
    <Section color={block.color} spacing={block.spacing} className="border-t border-current/10">
      <Container>
        <SectionHeading title={block.title} />
        <ul className={cx("grid gap-x-4 gap-y-8 @3xl:gap-x-6", block.columns === "2" ? "grid-cols-2" : gridCols[block.columns])}>
          {items.map((p) => (
            <li key={p.id}>
              <ProductCard product={p} design={ctx.design} locale={ctx.locale} showStock={block.showStock} showCod={block.showCod} />
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}

function CollectionMain({ block, ctx }: { block: BlockOf<"collection-main">; ctx: Ctx }) {
  const c = ctx.page.collection;
  if (!c) return ctx.editing ? <Placeholder text="Your collection’s products appear here." /> : null;
  return (
    <Container className="py-8 @5xl:py-12">
      <h1 dir="auto" className="font-display text-heading font-semibold tracking-display-lg @3xl:text-hero">{c.title}</h1>
      {block.showTabs && c.tabs.length > 2 ? (
        <nav aria-label="Collections" className="-mx-5 mt-5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
          <ul className="flex gap-2">
            {c.tabs.map((tab) => (
              <li key={tab.slug}>
                <Link
                  href={`/collections/${tab.slug}`}
                  aria-current={tab.slug === c.slug ? "page" : undefined}
                  className="inline-flex h-9 items-center rounded-pill border border-ink/15 px-4 text-sm font-medium whitespace-nowrap hover:border-ink aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-paper"
                >
                  {tab.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <div className="mt-6">
        <ProductGrid
          products={c.products}
          design={ctx.design}
          locale={ctx.locale}
          columns={block.columns}
          toolbar={block.showToolbar}
          showStock={block.showStock}
          showCod={block.showCod}
        />
      </div>
    </Container>
  );
}

function Announcement({ block }: { block: BlockOf<"announcement"> }) {
  if (!block.text.trim()) return null;
  const text = (
    <span dir="auto" className="px-6">
      {block.text}
    </span>
  );
  const inner = block.marquee ? (
    <div className="flex overflow-hidden whitespace-nowrap">
      <span className="sr-only">{block.text}</span>
      <div aria-hidden className="flex shrink-0 motion-safe:animate-marquee">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className="px-8">{block.text}</span>
        ))}
      </div>
    </div>
  ) : (
    <p className="text-center">{text}</p>
  );
  return (
    <div className={cx("py-2 text-xs font-medium @3xl:text-sm", surface[block.color])}>
      {block.href ? (
        <SmartLink href={block.href} className="block hover:underline">
          {inner}
        </SmartLink>
      ) : (
        inner
      )}
    </div>
  );
}

function Header({ block, ctx }: { block: BlockOf<"header">; ctx: Ctx }) {
  const links = [...block.links, ...ctx.menu.header].filter((l) => l.label.trim());
  const bag = (
    <Link href="/cart" aria-label={t(ctx.locale, "bag")} className="relative inline-flex size-10 items-center justify-center rounded-full hover:bg-current/10">
      <ShoppingBag aria-hidden className="size-5 stroke-[1.75]" />
      {ctx.editing ? null : <BagCount />}
    </Link>
  );
  const searchForm = (
    <form action="/search" role="search" className="relative">
      <label className="sr-only" htmlFor={`q-${block.id}`}>
        {t(ctx.locale, "searchProducts")}
      </label>
      <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 opacity-60" />
      <input
        id={`q-${block.id}`}
        name="q"
        type="search"
        placeholder={t(ctx.locale, "search")}
        className="store-input h-10 w-full rounded-input border border-current/20 bg-transparent ps-9 pe-3 text-sm placeholder:text-current/50 focus:border-current focus:outline-none"
      />
    </form>
  );
  const nav = (
    <ul className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm font-medium">
      {links.map((l, i) => (
        <li key={`${l.href}-${i}`}>
          <SmartLink href={l.href} className="py-1 hover:underline hover:underline-offset-4">
            {l.label}
          </SmartLink>
        </li>
      ))}
    </ul>
  );
  const mobileMenu = (
    <details className="group @4xl:hidden">
      <summary
        aria-label={t(ctx.locale, "menu")}
        className="flex size-10 cursor-pointer list-none items-center justify-center rounded-full hover:bg-current/10 [&::-webkit-details-marker]:hidden"
      >
        <Menu aria-hidden className="size-5 group-open:hidden" />
        <X aria-hidden className="hidden size-5 group-open:block" />
      </summary>
      <div className={cx("absolute inset-x-0 top-full z-40 border-b border-current/10 px-5 pt-3 pb-5 shadow-pop", surface[block.color])}>
        {block.showSearch ? <div className="mb-3">{searchForm}</div> : null}
        <ul className="flex flex-col text-md font-medium">
          {links.map((l, i) => (
            <li key={`${l.href}-${i}`} className="border-b border-current/10 last:border-b-0">
              <SmartLink href={l.href} className="block py-3">
                {l.label}
              </SmartLink>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );

  return (
    <header className={cx("relative z-30 border-b border-current/10", surface[block.color], block.sticky && !ctx.editing && "sticky top-0")}>
      <Container className="py-2.5 @3xl:py-3">
        {block.layout === "center" ? (
          <>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <div className="flex items-center gap-1">
                {mobileMenu}
                {block.showSearch ? <div className="hidden w-56 @4xl:block">{searchForm}</div> : null}
              </div>
              <Link href="/" className="justify-self-center">
                <StoreLogo brand={ctx.brand} design={ctx.design} />
              </Link>
              <div className="flex justify-end">{bag}</div>
            </div>
            {links.length ? <nav aria-label="Store" className="hidden justify-center pt-3 @4xl:flex">{nav}</nav> : null}
          </>
        ) : (
          <div className="flex items-center gap-2 @4xl:gap-8">
            {mobileMenu}
            <Link href="/" className="min-w-0 shrink-0">
              <StoreLogo brand={ctx.brand} design={ctx.design} />
            </Link>
            <nav aria-label="Store" className="hidden min-w-0 flex-1 @4xl:block">
              {nav}
            </nav>
            <div className="ms-auto flex items-center gap-2">
              {block.showSearch ? <div className="hidden w-56 @4xl:block">{searchForm}</div> : null}
              {block.showSearch ? (
                <Link href="/search" aria-label={t(ctx.locale, "search")} className="inline-flex size-10 items-center justify-center rounded-full hover:bg-current/10 @4xl:hidden">
                  <Search aria-hidden className="size-5 stroke-[1.75]" />
                </Link>
              ) : null}
              {bag}
            </div>
          </div>
        )}
      </Container>
    </header>
  );
}

function Buttons({
  primary,
  secondary,
  onDark,
  center,
}: {
  primary?: { label: string; href: string };
  secondary?: { label: string; href: string };
  onDark: boolean;
  center?: boolean;
}) {
  const items = [primary, secondary].filter((b): b is { label: string; href: string } => Boolean(b?.label.trim()));
  if (!items.length) return null;
  return (
    <div className={cx("mt-6 flex flex-wrap gap-3", center && "justify-center")}>
      {items.map((b, i) => (
        <SmartLink key={i} href={b.href || "/"} className={storeButtonClass(i === 0 ? "solid" : "outline", onDark)}>
          {b.label}
        </SmartLink>
      ))}
    </div>
  );
}

function Hero({ block, ctx }: { block: BlockOf<"hero">; ctx: Ctx }) {
  const dark = isDark(block.color);
  const primary = { label: block.buttonLabel, href: block.buttonHref };
  const secondary = { label: block.secondaryLabel, href: block.secondaryHref || "/" };
  const sizes = block.layout === "overlay" || block.layout === "image-only" ? "100vw" : "(min-width: 1024px) 50vw, 100vw";

  const text = (center: boolean, onDark: boolean) => (
    <div className={cx("max-w-xl", center && "mx-auto text-center")}>
      {block.eyebrow ? <p dir="auto" className="font-mono text-xs tracking-label uppercase opacity-80">{block.eyebrow}</p> : null}
      <h1 dir="auto" className="mt-3 font-display text-heading font-semibold tracking-display-lg text-balance @2xl:text-hero @5xl:text-jumbo">
        {block.headline}
      </h1>
      {block.subheading ? <p dir="auto" className="mt-4 text-md opacity-85 @3xl:text-lg">{block.subheading}</p> : null}
      <Buttons primary={primary} secondary={secondary} onDark={onDark} center={center} />
    </div>
  );

  const art = (className?: string, style?: CSSProperties) =>
    block.image ? (
      <StoreImage image={block.image} sizes={sizes} priority={ctx.first} fit={block.imageFit} className={cx("w-full rounded-card", className)} style={style} />
    ) : (
      <ArchArt
        color={block.color === "accent" ? ctx.look.theme.primary : ctx.look.theme.accent}
        gap={sectionColorValue(block.color, ctx.look.theme)}
        className={cx("mx-auto w-40 @3xl:w-64", className)}
      />
    );

  if (block.layout === "overlay" || block.layout === "image-only") {
    const overlayOnly = block.layout === "image-only";
    const inner = (
      <section className={cx("relative isolate flex items-center overflow-hidden", heroHeight[block.height], surface[block.color])}>
        {block.image ? (
          <StoreImage image={block.image} sizes="100vw" priority={ctx.first} className="absolute inset-0 -z-10 size-full" />
        ) : (
          <div aria-hidden className="absolute inset-0 -z-10 flex items-end justify-center opacity-90">
            {art("w-72 @3xl:w-[28rem]")}
          </div>
        )}
        {!overlayOnly ? (
          <>
            <div aria-hidden className="absolute inset-0 -z-10 bg-[#000]" style={{ opacity: block.image ? block.overlay / 100 : 0.15 }} />
            <Container className="py-14 text-[#fff]">{text(true, true)}</Container>
          </>
        ) : (
          <h1 className="sr-only">{block.headline}</h1>
        )}
      </section>
    );
    return overlayOnly && block.buttonHref && !ctx.editing ? (
      <SmartLink href={block.buttonHref} aria-label={block.buttonLabel || block.headline} className="block">
        {inner}
      </SmartLink>
    ) : (
      inner
    );
  }

  if (block.layout === "centered") {
    const frame = imageFrame(block.imageRatio, block.image, "aspect-[16/7]");
    return (
      <section className={cx(surface[block.color], { sm: "py-12", md: "py-16 @3xl:py-24", lg: "py-20 @3xl:py-32", full: cx("py-16", fullScreen) }[block.height])}>
        <Container>
          {text(true, dark)}
          {block.image ? <div className="mx-auto mt-10 max-w-5xl">{art(frame.className, frame.style)}</div> : null}
        </Container>
      </section>
    );
  }

  const imageFirst = block.layout === "text-right";
  const frame = imageFrame(block.imageRatio, block.image, "aspect-[4/3] @3xl:aspect-[5/4]");
  return (
    <section className={cx(surface[block.color], { sm: "py-10 @3xl:py-12", md: "py-12 @3xl:py-20", lg: "py-16 @3xl:py-28", full: cx("py-12", fullScreen) }[block.height])}>
      <Container className="grid items-center gap-8 @3xl:grid-cols-2 @3xl:gap-12">
        <div className={cx(imageFirst && "@3xl:order-2")}>{text(false, dark)}</div>
        <div className={cx(imageFirst && "@3xl:order-1")}>{block.image ? art(frame.className, frame.style) : art()}</div>
      </Container>
    </section>
  );
}

function ViewAll({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="text-sm font-semibold underline underline-offset-4 hover:opacity-80">
      {label}
    </Link>
  );
}

function Featured({ block, ctx }: { block: BlockOf<"featured">; ctx: Ctx }) {
  const items = productsFor(ctx.products, block.source, block.collection, block.limit);
  if (!items.length && !ctx.editing) return null;
  const wa = block.cta === "whatsapp" ? whatsappHref(ctx.whatsapp, `Hi ${ctx.brand}, I want to place an order.`) : null;
  const action =
    block.cta === "view-all" ? (
      <ViewAll href={sourceHref(block.source, block.collection)} label={t(ctx.locale, "viewAll")} />
    ) : block.cta === "whatsapp" ? (
      wa || ctx.editing ? (
        <ViewAll href={wa ?? "/"} label={t(ctx.locale, "chatOnWhatsapp")} />
      ) : undefined
    ) : undefined;
  return (
    <Section color={block.color} spacing={block.spacing}>
      <Container>
        <SectionHeading title={block.title} subtitle={block.subtitle} action={action} />
        {!items.length ? (
          <p className="rounded-row border border-dashed border-current/25 px-4 py-8 text-center text-sm opacity-75">
            No products match yet. Add active products{block.source === "sale" ? " with a compare-at price" : ""} and they appear here.
          </p>
        ) : block.layout === "carousel" ? (
          <ul className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 @3xl:-mx-8 @3xl:px-8 [scrollbar-width:thin]">
            {items.map((p) => (
              <li key={p.id} className="w-[46%] shrink-0 snap-start @3xl:w-[31%] @5xl:w-[23.5%]">
                <ProductCard product={p} design={ctx.design} locale={ctx.locale} showStock={block.showStock} showCod={block.showCod} />
              </li>
            ))}
          </ul>
        ) : (
          <ul className={cx("grid gap-x-4 gap-y-8 @3xl:gap-x-6", block.columns === "2" ? "grid-cols-2" : gridCols[block.columns])}>
            {items.map((p) => (
              <li key={p.id}>
                <ProductCard product={p} design={ctx.design} locale={ctx.locale} showStock={block.showStock} showCod={block.showCod} />
              </li>
            ))}
          </ul>
        )}
      </Container>
    </Section>
  );
}

function Collections({ block, ctx }: { block: BlockOf<"collections">; ctx: Ctx }) {
  const active = ctx.products.filter((p) => p.status === "active");
  const names = block.items.length ? block.items.filter((i) => i.collection.trim()) : collectionsOf(active).map((c) => ({ collection: c, label: "", image: null }));
  const tiles = names.map((item) => {
    const slug = collectionSlug(item.collection);
    const newest = [...active].filter((p) => collectionSlug(p.collection) === slug).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return { ...item, slug, label: item.label.trim() || item.collection, product: newest };
  });
  if (!tiles.length && !ctx.editing) return null;
  return (
    <Section color={block.color} spacing={block.spacing}>
      <Container>
        <SectionHeading title={block.title} />
        {tiles.length ? (
          <ul className={cx("grid gap-4 @3xl:gap-6", gridCols[block.columns])}>
            {tiles.map((tile, i) => {
              const frame = imageFrame(block.imageRatio, tile.image, "aspect-[4/5]");
              return (
              <li key={`${tile.slug}-${i}`}>
                <Link href={`/collections/${tile.slug}`} className={cx("group relative block overflow-hidden rounded-card bg-sand", frame.className)} style={frame.style}>
                  {tile.image ? (
                    <StoreImage image={tile.image} alt="" sizes="(min-width: 1024px) 33vw, 50vw" className="absolute inset-0 size-full transition duration-500 motion-safe:group-hover:scale-[1.03]" />
                  ) : tile.product ? (
                    <ProductMedia image={tile.product.images[0]} art={tile.product.art} alt="" className="absolute inset-0 size-full transition duration-500 motion-safe:group-hover:scale-[1.03]" />
                  ) : (
                    <StripeArt art={{ base: ctx.look.theme.secondary, stripe: ctx.look.theme.accent }} className="absolute inset-0 size-full" />
                  )}
                  <div aria-hidden className="absolute inset-0 bg-linear-to-t from-[#000]/60 via-[#000]/0 to-[#000]/0" />
                  <span dir="auto" className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 p-4 font-display text-lg font-semibold text-[#fff] @3xl:text-title">
                    {tile.label}
                    <span aria-hidden className="transition group-hover:translate-x-1 rtl:rotate-180">→</span>
                  </span>
                </Link>
              </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-row border border-dashed border-current/25 px-4 py-8 text-center text-sm opacity-75">
            Give products a collection name and they appear here.
          </p>
        )}
      </Container>
    </Section>
  );
}

function Banner({ block, ctx }: { block: BlockOf<"banner">; ctx: Ctx }) {
  const center = block.align === "center";
  const h = { sm: "min-h-56", md: "min-h-80", lg: "min-h-[28rem]", full: "min-h-[85svh] @3xl:min-h-[calc(100svh-4rem)]" }[block.height];
  const body = (onDark: boolean) => (
    <div className={cx("max-w-xl", center && "mx-auto text-center")}>
      <h2 dir="auto" className="font-display text-heading font-semibold tracking-display @3xl:text-stat">{block.title}</h2>
      {block.text ? <p dir="auto" className="mt-3 text-md opacity-85">{block.text}</p> : null}
      <Buttons primary={{ label: block.buttonLabel, href: block.buttonHref }} onDark={onDark} center={center} />
    </div>
  );
  if (block.image) {
    return (
      <section className={cx("relative isolate flex items-center overflow-hidden text-[#fff]", h)}>
        <StoreImage image={block.image} sizes="100vw" priority={ctx.first} className="absolute inset-0 -z-10 size-full" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-[#000]" style={{ opacity: block.overlay / 100 }} />
        <Container className="py-12">{body(true)}</Container>
      </section>
    );
  }
  return (
    <div className="bg-store-bg py-4 @3xl:py-6">
      <Container>
        <section className={cx("flex items-center rounded-card px-6 py-10 @3xl:px-12", h, surface[block.color])}>
          <div className="w-full">{body(isDark(block.color))}</div>
        </section>
      </Container>
    </div>
  );
}

const imageTextCols = {
  sm: { left: "@3xl:grid-cols-[1fr_2fr]", right: "@3xl:grid-cols-[2fr_1fr]", sizes: "(min-width: 1024px) 33vw, 100vw" },
  md: { left: "@3xl:grid-cols-2", right: "@3xl:grid-cols-2", sizes: "(min-width: 1024px) 50vw, 100vw" },
  lg: { left: "@3xl:grid-cols-[3fr_2fr]", right: "@3xl:grid-cols-[2fr_3fr]", sizes: "(min-width: 1024px) 60vw, 100vw" },
};

function ImageText({ block, ctx }: { block: BlockOf<"imagetext">; ctx: Ctx }) {
  const dark = isDark(block.color);
  const cols = imageTextCols[block.imageWidth];
  const frame = imageFrame(block.imageRatio, block.image, "aspect-[4/3]");
  return (
    <Section color={block.color} spacing={block.spacing}>
      <Container className={cx("grid items-center gap-8 @3xl:gap-14", cols[block.imageSide])}>
        <div className={cx(block.imageSide === "right" && "@3xl:order-2")}>
          {block.image ? (
            <StoreImage
              image={block.image}
              sizes={cols.sizes}
              priority={ctx.first}
              fit={block.imageFit}
              className={cx("w-full rounded-card", frame.className)}
              style={frame.style}
            />
          ) : (
            <div className={cx("flex items-end justify-center overflow-hidden rounded-card bg-current/5", frame.className || "aspect-[4/3]")}>
              <ArchArt color={ctx.look.theme.primary} gap={sectionColorValue(block.color, ctx.look.theme)} className="w-1/2" />
            </div>
          )}
        </div>
        <div>
          {block.eyebrow ? <p dir="auto" className="font-mono text-xs tracking-label uppercase opacity-75">{block.eyebrow}</p> : null}
          {block.title ? <h2 dir="auto" className="mt-2 font-display text-heading font-semibold tracking-display">{block.title}</h2> : null}
          <RichText source={block.body} className={cx("mt-4", dark && "[&_a]:text-current")} />
          <Buttons primary={{ label: block.buttonLabel, href: block.buttonHref }} onDark={dark} />
        </div>
      </Container>
    </Section>
  );
}

function Features({ block }: { block: BlockOf<"features"> }) {
  if (!block.items.length) return null;
  const cols = { "2": "@2xl:grid-cols-2", "3": "@2xl:grid-cols-3", "4": "@2xl:grid-cols-2 @4xl:grid-cols-4" }[block.columns];
  return (
    <Section color={block.color} spacing={block.spacing}>
      <Container>
        <SectionHeading title={block.title} center />
        <ul className={cx("grid gap-6 @3xl:gap-8", cols)}>
          {block.items.map((item, i) => (
            <li key={i} className="flex gap-4 @2xl:flex-col @2xl:items-center @2xl:text-center">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-current/8">
                <FeatureIconGlyph icon={item.icon} className="size-5 stroke-[1.75]" />
              </span>
              <div>
                <h3 dir="auto" className="text-md font-semibold">{item.title}</h3>
                {item.text ? <p dir="auto" className="mt-1 text-sm opacity-75">{item.text}</p> : null}
              </div>
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}

type TrustBadge = {
  key: string;
  icon: FeatureIcon;
  title: string;
  text?: string;
  href?: string | null;
  placeholder?: boolean;
};

function Trust({ block, ctx }: { block: BlockOf<"trust">; ctx: Ctx }) {
  const badges: TrustBadge[] = [];
  if (block.showCod) {
    badges.push({
      key: "cod",
      icon: "banknote",
      title: t(ctx.locale, "cashOnDelivery"),
      text: t(ctx.locale, "payRiderOnArrival"),
    });
  }
  if (block.showShipping) {
    if (ctx.delivery && ctx.delivery.freeOver > 0) {
      badges.push({
        key: "shipping",
        icon: "truck",
        title: t(ctx.locale, "freeShippingOver", { amount: formatMoney(ctx.delivery.freeOver) }),
      });
    } else if (ctx.delivery && ctx.delivery.fee > 0) {
      badges.push({
        key: "shipping",
        icon: "truck",
        title: t(ctx.locale, "deliveryFeeAmount", { amount: formatMoney(ctx.delivery.fee) }),
      });
    } else if (ctx.editing) {
      badges.push({
        key: "shipping",
        icon: "truck",
        title: "Free shipping",
        text: "Set a free-shipping threshold in Settings → Store.",
        placeholder: true,
      });
    }
  }
  if (block.showReturns && block.returnsText.trim()) {
    badges.push({
      key: "returns",
      icon: "refresh",
      title: block.returnsText.trim(),
    });
  }
  if (block.showWhatsapp) {
    const href = whatsappHref(ctx.whatsapp, `Hi ${ctx.brand}!`);
    if (href) {
      badges.push({
        key: "whatsapp",
        icon: "message",
        title: t(ctx.locale, "chatOnWhatsapp"),
        href,
      });
    } else if (ctx.editing) {
      badges.push({
        key: "whatsapp",
        icon: "message",
        title: t(ctx.locale, "chatOnWhatsapp"),
        text: "Add a WhatsApp number in Settings → Store.",
        placeholder: true,
      });
    }
  }
  if (!badges.length) return null;

  if (block.layout === "strip") {
    return (
      <Section color={block.color} spacing={block.spacing}>
        <Container>
          <SectionHeading title={block.title} center />
          <ul className="flex flex-wrap items-stretch justify-center gap-3 @3xl:gap-4">
            {badges.map((badge) => {
              const body = (
                <span
                  className={cx(
                    "inline-flex h-full items-center gap-2.5 rounded-row px-4 py-3 text-sm",
                    badge.placeholder ? "border border-dashed border-current/30 opacity-70" : "bg-current/6",
                  )}
                >
                  <FeatureIconGlyph icon={badge.icon} className="size-4 shrink-0 stroke-[1.75]" />
                  <span className="min-w-0">
                    <span dir="auto" className="block font-semibold">{badge.title}</span>
                    {badge.text ? <span dir="auto" className="mt-0.5 block text-xs opacity-75">{badge.text}</span> : null}
                  </span>
                </span>
              );
              return (
                <li key={badge.key} className="min-w-0">
                  {badge.href && !badge.placeholder ? (
                    <SmartLink href={badge.href} className="block hover:opacity-90">
                      {body}
                    </SmartLink>
                  ) : (
                    body
                  )}
                </li>
              );
            })}
          </ul>
        </Container>
      </Section>
    );
  }

  return (
    <Section color={block.color} spacing={block.spacing}>
      <Container>
        <SectionHeading title={block.title} center />
        <ul className={cx("grid gap-6 @3xl:gap-8", badges.length === 1 ? "" : badges.length === 2 ? "@2xl:grid-cols-2" : "@2xl:grid-cols-2 @4xl:grid-cols-4")}>
          {badges.map((badge) => {
            const body = (
              <div className={cx("flex gap-4 @2xl:flex-col @2xl:items-center @2xl:text-center", badge.placeholder && "opacity-70")}>
                <span
                  className={cx(
                    "flex size-12 shrink-0 items-center justify-center rounded-full",
                    badge.placeholder ? "border border-dashed border-current/30" : "bg-current/8",
                  )}
                >
                  <FeatureIconGlyph icon={badge.icon} className="size-5 stroke-[1.75]" />
                </span>
                <div>
                  <h3 dir="auto" className="text-md font-semibold">{badge.title}</h3>
                  {badge.text ? <p dir="auto" className="mt-1 text-sm opacity-75">{badge.text}</p> : null}
                </div>
              </div>
            );
            return (
              <li key={badge.key}>
                {badge.href && !badge.placeholder ? (
                  <SmartLink href={badge.href} className="block hover:opacity-90">
                    {body}
                  </SmartLink>
                ) : (
                  body
                )}
              </li>
            );
          })}
        </ul>
      </Container>
    </Section>
  );
}

function Stars({ rating }: { rating: number }) {
  return (
    <span className="flex gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} aria-hidden className={cx("size-4", i < rating ? "fill-store-accent text-store-accent" : "opacity-25")} />
      ))}
    </span>
  );
}

function Reviews({ block }: { block: BlockOf<"reviews"> }) {
  if (!block.reviews.length) return null;
  return (
    <Section color={block.color} spacing={block.spacing}>
      <Container>
        <SectionHeading title={block.title} />
        <ul className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 @3xl:mx-0 @3xl:grid @3xl:grid-cols-3 @3xl:overflow-visible @3xl:px-0">
          {block.reviews.map((r, i) => (
            <li key={i} className="flex w-[82%] shrink-0 snap-start flex-col rounded-row border border-current/12 bg-current/[0.03] p-5 @3xl:w-auto">
              <Stars rating={r.rating} />
              <p dir="auto" className="mt-3 flex-1 text-md">“{r.text}”</p>
              <p className="mt-4 text-sm font-semibold">
                {r.name}
                {r.city ? <span className="font-normal opacity-70"> · {r.city}</span> : null}
              </p>
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}

function Faq({ block }: { block: BlockOf<"faq"> }) {
  if (!block.items.length) return null;
  return (
    <Section color={block.color} spacing={block.spacing}>
      <Container className="max-w-3xl">
        <SectionHeading title={block.title} center />
        <div className="divide-y divide-current/12 border-y border-current/12">
          {block.items.map((item, i) => (
            <details key={i} className="group" open={i === 0}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-start text-md font-semibold [&::-webkit-details-marker]:hidden">
                <span dir="auto">{item.question}</span>
                <ChevronDown aria-hidden className="size-4 shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <RichText source={item.answer} className="pb-5 opacity-85 [&_a]:text-current" />
            </details>
          ))}
        </div>
      </Container>
    </Section>
  );
}

function Gallery({ block, ctx }: { block: BlockOf<"gallery">; ctx: Ctx }) {
  const items = ctx.editing ? block.images : block.images.filter((i) => i.image);
  if (!items.length) return null;
  return (
    <Section color={block.color} spacing={block.spacing}>
      <Container>
        <SectionHeading title={block.title} />
        <ul className={cx("grid gap-3 @3xl:gap-5", gridCols[block.columns], block.imageRatio === "original" && "items-start")}>
          {items.map((item, i) => {
            const frame = imageFrame(block.imageRatio, item.image, "aspect-square");
            const tile = (
              <figure>
                {item.image ? (
                  <StoreImage
                    image={item.image}
                    sizes="(min-width: 1024px) 33vw, 50vw"
                    fit={block.imageFit}
                    className={cx("w-full rounded-row", frame.className)}
                    style={frame.style}
                  />
                ) : (
                  <div className={cx("flex items-center justify-center rounded-row border border-dashed border-current/25 text-xs opacity-60", frame.className || "aspect-square")}>
                    Add a photo
                  </div>
                )}
                {item.caption ? <figcaption dir="auto" className="mt-2 text-sm opacity-80">{item.caption}</figcaption> : null}
              </figure>
            );
            return <li key={i}>{item.href ? <SmartLink href={item.href} className="block hover:opacity-90">{tile}</SmartLink> : tile}</li>;
          })}
        </ul>
      </Container>
    </Section>
  );
}

function Cta({ block, ctx }: { block: BlockOf<"cta">; ctx: Ctx }) {
  const dark = isDark(block.color);
  const href = block.action === "whatsapp" ? whatsappHref(ctx.whatsapp, `Hi ${ctx.brand}!`) ?? (ctx.editing ? "/" : null) : block.buttonHref;
  return (
    <Section color={block.color} spacing={block.spacing}>
      <Container className="max-w-3xl text-center">
        <h2 dir="auto" className="font-display text-heading font-semibold tracking-display @3xl:text-stat">{block.title}</h2>
        {block.text ? <p dir="auto" className="mx-auto mt-3 max-w-xl text-md opacity-85">{block.text}</p> : null}
        {href && block.buttonLabel ? (
          <div className="mt-6 flex justify-center">
            <SmartLink href={href} className={storeButtonClass("solid", dark)}>
              {block.action === "whatsapp" ? <MessageCircle aria-hidden className="size-4" /> : null}
              {block.buttonLabel}
            </SmartLink>
          </div>
        ) : null}
      </Container>
    </Section>
  );
}

function Footer({ block, ctx }: { block: BlockOf<"footer">; ctx: Ctx }) {
  const links = [...block.links, ...ctx.menu.footer].filter((l) => l.label.trim());
  const social = (Object.keys(ctx.design.social) as Array<keyof StoreDesign["social"]>).filter((k) => ctx.design.social[k]);
  const wa = whatsappHref(ctx.whatsapp);
  return (
    <footer className={cx("border-t border-current/10 pt-12 pb-8 text-sm", surface[block.color])}>
      <Container>
        <div className="grid gap-8 @3xl:grid-cols-[2fr_1fr_1fr]">
          <div className="max-w-sm">
            <StoreLogo brand={ctx.brand} design={ctx.design} wordmark={!ctx.design.footerLogo} />
            {block.about ? <p dir="auto" className="mt-3 opacity-75">{block.about}</p> : null}
            {block.showSocial && social.length ? (
              <ul className="mt-4 flex gap-2" aria-label={t(ctx.locale, "followUs")}>
                {social.map((k) => (
                  <li key={k}>
                    <a href={ctx.design.social[k]} target="_blank" rel="noopener noreferrer" aria-label={SOCIAL_LABELS[k]} className="flex size-9 items-center justify-center rounded-full border border-current/20 hover:bg-current/10">
                      <SocialIcon kind={k} className="size-4" />
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          {links.length ? (
            <nav aria-label="Footer">
              <ul className="flex flex-col gap-2">
                {links.map((l, i) => (
                  <li key={`${l.href}-${i}`}>
                    <SmartLink href={l.href} className="opacity-80 hover:underline hover:opacity-100">
                      {l.label}
                    </SmartLink>
                  </li>
                ))}
              </ul>
            </nav>
          ) : (
            <div />
          )}
          <div className="flex flex-col items-start gap-3">
            {block.showPayments ? (
              <span className="inline-flex items-center gap-2 rounded-pill border border-current/20 px-3 py-1.5 text-xs font-semibold">
                <Banknote aria-hidden className="size-4" /> {t(ctx.locale, "cashOnDelivery")}
              </span>
            ) : null}
            {wa ? (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 opacity-80 hover:underline hover:opacity-100">
                <MessageCircle aria-hidden className="size-4" /> {t(ctx.locale, "contactStore")}
              </a>
            ) : null}
          </div>
        </div>
        {block.text ? <p dir="auto" className="mt-10 border-t border-current/10 pt-6 text-xs opacity-70">{block.text}</p> : null}
      </Container>
    </footer>
  );
}
