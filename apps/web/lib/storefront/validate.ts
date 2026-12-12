import type { Block, BlockType, ImageRef } from "./blocks";
import { ADDABLE_BY_KIND, BLOCK_DEFS, ICON_OPTIONS, REQUIRED_BY_KIND, SECTION_COLORS, type FieldDef, type PageKind } from "./schema";

/**
 * Editor input comes from the browser, so it is rebuilt field by field from
 * BLOCK_DEFS: only known block types and fields survive, strings are
 * clamped, enums are checked, links must be store-relative or https, images
 * must be this store's uploads. Merchants never get to inject markup or code.
 *
 * The same function upgrades blocks saved by older versions: missing fields
 * take their defaults, retired shapes are dropped.
 */

type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, max: number, fallback = "") => (typeof v === "string" ? v.slice(0, max) : fallback);
const bool = (v: unknown, fallback = true) => (typeof v === "boolean" ? v : fallback);
const id = (v: unknown) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : null);

const RELATIVE = /^\/(?!\/)[A-Za-z0-9/_\-.?=&%#]*$/;
const HTTPS = /^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?::\d{2,5})?(\/[^\s<>"'`\\]*)?$/;
const CONTACT = /^(tel:\+?[0-9]{7,15}|mailto:[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})$/;

/** Store-relative paths only ("/collections/sale"); anything else becomes "/". */
export function safeHref(v: unknown): string {
  const s = str(v, 200).trim();
  return RELATIVE.test(s) ? s : "/";
}

/**
 * Links merchants place on buttons and menus: store paths, https URLs
 * (Instagram, a size chart…), phone and email. Everything else falls back.
 */
export function safeLinkHref(v: unknown, fallback = "/"): string {
  const s = str(v, 300).trim();
  if (RELATIVE.test(s) || HTTPS.test(s) || CONTACT.test(s)) return s;
  return fallback;
}

export const isExternalHref = (href: string) => !href.startsWith("/");

const IMAGE_KEY = /^[a-z0-9]{10,40}\/[a-f0-9]{16}$/;

export function parseImage(v: unknown, tenantId?: string): ImageRef | null {
  if (!isObj(v) || typeof v.key !== "string" || !IMAGE_KEY.test(v.key)) return null;
  if (tenantId && !v.key.startsWith(`${tenantId}/`)) return null;
  const dim = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.max(1, Math.min(10_000, Math.round(n))) : 1);
  const image: ImageRef = { key: v.key, width: dim(v.width), height: dim(v.height), alt: str(v.alt, 120) };
  // Crop: kept only when it differs from the default (centred, no zoom).
  const pct = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 50);
  if (isObj(v.focus)) {
    const focus = { x: pct(v.focus.x), y: pct(v.focus.y) };
    if (focus.x !== 50 || focus.y !== 50) image.focus = focus;
  }
  if (typeof v.zoom === "number" && Number.isFinite(v.zoom)) {
    const zoom = Math.max(100, Math.min(300, Math.round(v.zoom)));
    if (zoom > 100) image.zoom = zoom;
  }
  return image;
}

export interface ParseOptions {
  /** When set, images must belong to this store. */
  tenantId?: string;
}

function parseField(f: FieldDef, raw: unknown, fallback: unknown, opts: ParseOptions): unknown {
  switch (f.kind) {
    case "text":
    case "richtext":
      return str(raw, f.max, typeof fallback === "string" ? fallback : "");
    case "collection":
      return str(raw, 60, typeof fallback === "string" ? fallback : "");
    case "href":
      if (raw === undefined) return fallback;
      if (f.optional && (raw === "" || raw === null)) return "";
      return safeLinkHref(raw, f.optional ? "" : "/");
    case "choice":
      return f.options.some((o) => o.value === raw) ? raw : fallback;
    case "count":
      return f.options.includes(raw as number) ? raw : fallback;
    case "range":
      return typeof raw === "number" && Number.isFinite(raw)
        ? Math.max(f.min, Math.min(f.max, Math.round(raw / f.step) * f.step))
        : fallback;
    case "toggle":
      return bool(raw, typeof fallback === "boolean" ? fallback : false);
    case "color":
      return (SECTION_COLORS as unknown[]).includes(raw) ? raw : fallback;
    case "icon":
      return (ICON_OPTIONS as readonly unknown[]).includes(raw) ? raw : fallback;
    case "image":
      return raw === undefined ? fallback : parseImage(raw, opts.tenantId);
    case "list": {
      if (!Array.isArray(raw)) return fallback;
      const template = f.item();
      return raw.filter(isObj).slice(0, f.max).map((item) => parseFields(f.fields, item, template, opts));
    }
  }
}

function parseFields(fields: FieldDef[], raw: Obj, defaults: Obj, opts: ParseOptions): Obj {
  const out: Obj = {};
  for (const f of fields) out[f.key] = parseField(f, raw[f.key], defaults[f.key], opts);
  return out;
}

/** Older saves used a few different names; map them before parsing. */
function upgrade(type: BlockType, raw: Obj): Obj {
  if (type === "reviews" && Array.isArray(raw.reviews)) {
    return { ...raw, reviews: raw.reviews.map((r) => (isObj(r) && r.rating === undefined ? { ...r, rating: 5 } : r)) };
  }
  if (type === "featured") {
    let next = raw;
    if (typeof raw.columns === "undefined" && typeof raw.limit === "number") {
      next = { ...next, columns: raw.limit % 3 === 0 && raw.limit !== 12 ? "3" : "4" };
    }
    // Older featured sections had a boolean “View all” toggle.
    if (typeof raw.cta === "undefined") {
      next = { ...next, cta: raw.showViewAll === false ? "none" : "view-all" };
    }
    return next;
  }
  return raw;
}

export function parseBlock(raw: unknown, opts: ParseOptions = {}): Block | null {
  if (!isObj(raw)) return null;
  const blockId = id(raw.id);
  if (!blockId || typeof raw.type !== "string" || !Object.hasOwn(BLOCK_DEFS, raw.type)) return null;
  const type = raw.type as BlockType;
  const def = BLOCK_DEFS[type];
  const fields = parseFields(def.fields, upgrade(type, raw), def.defaults() as Obj, opts);
  return { id: blockId, type, visible: bool(raw.visible), ...fields } as Block;
}

export function parseBlocks(input: unknown, opts: ParseOptions = {}): Block[] {
  if (!Array.isArray(input)) throw new Error("blocks must be an array");
  if (input.length > 60) throw new Error("too many sections");
  const seen = new Set<string>();
  const singletons = new Set<string>();
  const out: Block[] = [];
  for (const raw of input) {
    const block = parseBlock(raw, opts);
    // Unknown types, bad ids and duplicates are dropped, never rendered.
    if (!block || seen.has(block.id)) continue;
    seen.add(block.id);
    if (BLOCK_DEFS[block.type].singleton || BLOCK_DEFS[block.type].unique) {
      if (singletons.has(block.type)) continue;
      singletons.add(block.type);
    }
    out.push(block);
  }
  return out;
}

/**
 * Keep only the sections a kind of page may have, and make sure a template
 * has its main section (added first if it went missing).
 */
export function forPage(kind: PageKind, blocks: Block[]): Block[] {
  const required = REQUIRED_BY_KIND[kind];
  const allowed = new Set<string>([...ADDABLE_BY_KIND[kind], ...(required ? [required] : [])]);
  const out = blocks.filter((b) => allowed.has(b.type));
  if (required && !out.some((b) => b.type === required)) {
    const main = { id: "main", type: required, visible: true, ...BLOCK_DEFS[required].defaults() } as Block;
    out.unshift(main);
  }
  // The main section can't be hidden: the page would show nothing to buy.
  return out.map((b) => (b.type === required && !b.visible ? { ...b, visible: true } : b));
}

/** Read stored blocks leniently: bad data renders as nothing rather than crashing a store. */
export function readBlocks(input: unknown): Block[] {
  try {
    return parseBlocks(Array.isArray(input) ? input : []);
  } catch {
    return [];
  }
}
