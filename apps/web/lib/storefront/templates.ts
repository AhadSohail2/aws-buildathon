import type { StoreTheme } from "@crackastore/ui";
import type { Block, BlockOf, BlockType } from "./blocks";
import { BLOCK_DEFS } from "./schema";

/** Starting theme for new stores ("Classic"). */
export const CLASSIC_THEME: StoreTheme = {
  primary: "#9C3D2A",
  background: "#F7EFE2",
  accent: "#E2A93B",
  secondary: "#2D6A6A",
  onPrimary: "#FFFCF5",
};

function block<T extends BlockType>(id: string, type: T, patch: Partial<BlockOf<T>> = {}): BlockOf<T> {
  return { id, type, visible: true, ...BLOCK_DEFS[type].defaults(), ...patch } as BlockOf<T>;
}

/** Starter home page for a new store; the merchant edits it in the editor. */
export function starterHomePage(storeName: string): Block[] {
  return [
    block("b-ann", "announcement", { text: "Cash on delivery across Pakistan" }),
    block("b-head", "header"),
    block("b-hero", "hero", { headline: `Welcome to ${storeName}.` }),
    block("b-trust", "trust"),
    block("b-feat", "featured", { title: "New this week", showCod: true, showStock: true }),
    block("b-why", "features"),
    block("b-faq", "faq"),
    block("b-foot", "footer", { text: `© ${storeName}` }),
  ];
}

/** Default product and collection page templates: what stores showed before customising. */
export function defaultTemplate(kind: "product" | "collection"): Block[] {
  return kind === "product"
    ? [block("main", "product-main"), block("related", "related")]
    : [block("main", "collection-main")];
}
