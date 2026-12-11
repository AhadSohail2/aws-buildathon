import { isSafeColor, toMinor } from "@crackastore/ui";

/**
 * One validation path for every way a product enters the catalog: the add
 * product form and the CSV import. Money comes in as rupees text
 * ("6,450") and leaves as integer paisa.
 */

export interface ProductInput {
  name: string;
  slug: string;
  sku: string;
  description: string;
  status: "draft" | "active";
  price: number;
  compareAtPrice: number | null;
  costPrice: number | null;
  stock: number;
  lowStockAt: number;
  weightGrams: number;
  collection: string;
  tags: string[];
  colors: Array<{ name: string; hex: string }>;
  sizes: string[];
  barcode: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
}

export type FieldErrors = Partial<Record<keyof ProductInput | "form", string>>;

export type Raw = Partial<Record<keyof ProductInput, string>>;

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** "Rs 6,450.50" -> 645050 paisa; empty -> null; garbage -> NaN. */
export function parseRupees(v: string | undefined): number | null {
  const s = (v ?? "").replace(/rs\.?|pkr|,|\s/gi, "");
  if (!s) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return Number.NaN;
  return toMinor(Number(s));
}

function parseInt0(v: string | undefined, fallback: number): number {
  const s = (v ?? "").replace(/,|\s/g, "");
  if (!s) return fallback;
  return /^\d+$/.test(s) ? Number(s) : Number.NaN;
}

/** "0.8 kg", "800 g", "800" (grams) -> grams. */
export function parseWeight(v: string | undefined): number {
  const s = (v ?? "").trim().toLowerCase();
  if (!s) return 500;
  const m = s.match(/^(\d+(?:\.\d+)?)\s*(kg|g)?$/);
  if (!m) return Number.NaN;
  const n = Number(m[1]);
  return Math.round(m[2] === "kg" ? n * 1000 : n);
}

const list = (v: string | undefined, max: number) =>
  (v ?? "")
    .split(/[|,;]/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, max);

/** "Teal #2D6A6A | Brick #9C3D2A" or "Teal|Brick" (hex optional). */
export function parseColors(v: string | undefined): Array<{ name: string; hex: string }> {
  return list(v, 12).map((c) => {
    const m = c.match(/^(.*?)\s*(#[0-9a-f]{6})$/i);
    const name = (m ? m[1]! : c).trim().slice(0, 30) || "Colour";
    const hex = m && isSafeColor(m[2]!) ? m[2]!.toUpperCase() : "#2D6A6A";
    return { name, hex };
  });
}

export function validateProduct(raw: Raw): { ok: true; value: ProductInput } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const name = (raw.name ?? "").trim();
  if (name.length < 2 || name.length > 120) errors.name = "Give the product a name (2–120 characters).";

  const sku = (raw.sku ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(sku)) errors.sku = "SKU: letters, numbers, dots or dashes (max 40).";

  const slug = slugify(raw.slug?.trim() || name);
  if (!slug) errors.slug = "Add a URL for this product.";

  const price = parseRupees(raw.price);
  if (price === null || Number.isNaN(price) || price <= 0) errors.price = "Enter a price in rupees, e.g. 6450.";
  const compareAtPrice = parseRupees(raw.compareAtPrice);
  if (compareAtPrice !== null && (Number.isNaN(compareAtPrice) || (price !== null && compareAtPrice <= price))) {
    errors.compareAtPrice = "Compare-at price must be higher than the price.";
  }
  const costPrice = parseRupees(raw.costPrice);
  if (costPrice !== null && Number.isNaN(costPrice)) errors.costPrice = "Enter the cost in rupees.";

  const stock = parseInt0(raw.stock, 0);
  if (Number.isNaN(stock) || stock > 1_000_000) errors.stock = "Stock must be a whole number.";
  const lowStockAt = parseInt0(raw.lowStockAt, 10);
  if (Number.isNaN(lowStockAt)) errors.lowStockAt = "Must be a whole number.";

  const weightGrams = parseWeight(raw.weightGrams);
  if (Number.isNaN(weightGrams) || weightGrams <= 0 || weightGrams > 50_000) errors.weightGrams = "Weight like 0.8 kg or 800 g (max 50 kg).";

  const status = (raw.status ?? "draft").trim().toLowerCase();
  if (status !== "draft" && status !== "active") errors.status = "Status is draft or active.";

  const barcode = (raw.barcode ?? "").trim();
  if (barcode && !/^[A-Za-z0-9-]{4,40}$/.test(barcode)) errors.barcode = "Barcode: 4–40 letters or numbers.";
  const seoTitle = (raw.seoTitle ?? "").trim();
  if (seoTitle.length > 70) errors.seoTitle = "Keep the search title under 70 characters.";
  const seoDescription = (raw.seoDescription ?? "").trim();
  if (seoDescription.length > 160) errors.seoDescription = "Keep the search description under 160 characters.";

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name, slug, sku, status: status as "draft" | "active",
      description: (raw.description ?? "").trim().slice(0, 5000),
      price: price!, compareAtPrice, costPrice,
      stock, lowStockAt, weightGrams,
      collection: (raw.collection ?? "").trim().slice(0, 60),
      tags: list(raw.tags, 20).map((t) => t.slice(0, 30)),
      colors: parseColors(raw.colors),
      sizes: list(raw.sizes, 12).map((s) => s.slice(0, 20)),
      barcode: barcode || null,
      seoTitle: seoTitle || null,
      seoDescription: seoDescription || null,
    },
  };
}

/** Margin as a whole percentage, or null when cost is unknown. */
export function marginPct(price: number | null, cost: number | null): number | null {
  if (!price || cost === null || Number.isNaN(cost) || Number.isNaN(price)) return null;
  return Math.round(((price - cost) / price) * 100);
}
