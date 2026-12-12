import { validateProduct, type FieldErrors, type ProductInput, type Raw } from "./product-input";

/** RFC 4180 CSV: quoted fields, escaped quotes, CRLF/LF, BOM. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

export type ImportField = keyof ProductInput;

export const IMPORT_FIELDS: Array<{ field: ImportField; label: string; required?: boolean }> = [
  { field: "name", label: "Name", required: true },
  { field: "sku", label: "SKU", required: true },
  { field: "price", label: "Price (Rs)", required: true },
  { field: "compareAtPrice", label: "Compare-at price" },
  { field: "costPrice", label: "Cost" },
  { field: "stock", label: "Stock" },
  { field: "status", label: "Status" },
  { field: "collection", label: "Collection" },
  { field: "description", label: "Description" },
  { field: "weightGrams", label: "Weight" },
  { field: "tags", label: "Tags" },
  { field: "colors", label: "Colours" },
  { field: "sizes", label: "Sizes" },
  { field: "barcode", label: "Barcode" },
  { field: "seoTitle", label: "SEO title" },
  { field: "seoDescription", label: "SEO description" },
];

/**
 * Sample CSV merchants can download and fill. Headers match Shopify-style
 * synonyms so autoMap picks them up, plus a couple of CrackAStore extras.
 */
export const PRODUCT_CSV_TEMPLATE = [
  "Title,Variant SKU,Variant Price,Variant Inventory Qty,Status,Collection,Description,Tags,Colours,Sizes,Compare-at price",
  "Cotton Kurta,CK-001,2490,12,active,Kurtas,Everyday cotton kurta,summer|cotton,Teal|Brick,S|M|L,3200",
  "Pashmina Wrap,PW-118,8200,8,active,Shawls,Soft pashmina wrap,winter,Mustard,Regular,9500",
  "Wool Cap Set,WC-402,1800,0,draft,Accessories,Matching wool cap set,,,One size,",
].join("\r\n");

const SYNONYMS: Record<ImportField, string[]> = {
  name: ["name", "title", "product", "product name", "item"],
  slug: ["slug", "handle", "url"],
  sku: ["sku", "code", "item code", "product code", "variant sku"],
  price: ["price", "sale price", "selling price", "rate", "variant price"],
  compareAtPrice: ["compare at price", "compare-at price", "mrp", "original price", "list price", "variant compare at price"],
  costPrice: ["cost", "cost price", "cost per item", "purchase price"],
  stock: ["stock", "qty", "quantity", "inventory", "inventory qty", "variant inventory qty"],
  lowStockAt: ["low stock", "reorder level"],
  status: ["status", "published", "state"],
  collection: ["collection", "category", "type", "product type"],
  description: ["description", "body", "body (html)", "details"],
  weightGrams: ["weight", "weight (g)", "weight (kg)", "grams", "variant grams"],
  tags: ["tags", "keywords"],
  colors: ["colors", "colours", "color", "colour", "option1 value"],
  sizes: ["sizes", "size", "option2 value"],
  barcode: ["barcode", "ean", "upc", "gtin", "variant barcode"],
  seoTitle: ["seo title", "meta title"],
  seoDescription: ["seo description", "meta description"],
};

const norm = (h: string) => h.toLowerCase().replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();

/** Best-guess column for each field from the CSV header row. */
export function autoMap(headers: string[]): Partial<Record<ImportField, number>> {
  const map: Partial<Record<ImportField, number>> = {};
  const used = new Set<number>();
  for (const { field } of IMPORT_FIELDS) {
    const idx = headers.findIndex((h, i) => !used.has(i) && SYNONYMS[field].includes(norm(h)));
    if (idx >= 0) {
      map[field] = idx;
      used.add(idx);
    }
  }
  return map;
}

export interface ImportRow {
  line: number;
  raw: Raw;
}

export interface ImportPlan {
  ready: Array<{ line: number; value: ProductInput }>;
  attention: Array<{ line: number; name: string; errors: FieldErrors }>;
}

export function rowsToRaw(rows: string[][], mapping: Partial<Record<ImportField, number>>): ImportRow[] {
  return rows.map((r, i) => {
    const raw: Raw = {};
    for (const [field, idx] of Object.entries(mapping) as Array<[ImportField, number]>) {
      if (idx !== undefined && idx >= 0) raw[field] = r[idx] ?? "";
    }
    return { line: i + 2, raw };
  });
}

/** Validate every row and catch duplicate SKUs inside the file. */
export function planImport(rows: ImportRow[], defaults: { status?: "draft" | "active" } = {}): ImportPlan {
  const plan: ImportPlan = { ready: [], attention: [] };
  const skus = new Map<string, number>();
  for (const { line, raw } of rows) {
    const res = validateProduct({ ...raw, status: raw.status?.trim() ? normaliseStatus(raw.status) : (defaults.status ?? "draft") });
    if (!res.ok) {
      plan.attention.push({ line, name: raw.name ?? "", errors: res.errors });
      continue;
    }
    const dup = skus.get(res.value.sku);
    if (dup) {
      plan.attention.push({ line, name: res.value.name, errors: { sku: `Same SKU as line ${dup}.` } });
      continue;
    }
    skus.set(res.value.sku, line);
    plan.ready.push({ line, value: res.value });
  }
  return plan;
}

function normaliseStatus(s: string): string {
  const v = s.trim().toLowerCase();
  if (["true", "yes", "active", "published", "1"].includes(v)) return "active";
  if (["false", "no", "draft", "hidden", "0"].includes(v)) return "draft";
  return v;
}
