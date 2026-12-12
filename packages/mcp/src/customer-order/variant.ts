import type { ShopProduct } from "@crackastore/store";

function needsVariant(product: ShopProduct): boolean {
  return (product.colors?.length ?? 0) > 1 || (product.sizes?.length ?? 0) > 1;
}

function defaultVariant(product: ShopProduct): string {
  const color = product.colors.length === 1 ? product.colors[0]!.name : null;
  const size = product.sizes.length === 1 ? product.sizes[0]! : null;
  if (!needsVariant(product)) {
    return [color, size].filter(Boolean).join(" · ");
  }
  return "";
}

function normalizeOption(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\u0600-\u06ff]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(value: string): string[] {
  return normalizeOption(value)
    .split(" ")
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

/** Small edit distance for typos like "regualr" → "regular". */
function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const rows = a.length + 1;
  const cols = b.length + 1;
  const matrix: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
  for (let i = 0; i < rows; i++) matrix[i]![0] = i;
  for (let j = 0; j < cols; j++) matrix[0]![j] = j;
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i]![j] = Math.min(
        matrix[i - 1]![j]! + 1,
        matrix[i]![j - 1]! + 1,
        matrix[i - 1]![j - 1]! + cost,
      );
    }
  }
  return matrix[a.length]![b.length]!;
}

function fuzzyTokenMatch(token: string, option: string): boolean {
  if (!token || !option) return false;
  if (token === option) return true;
  if (token.length >= 3 && option.length >= 3 && (token.startsWith(option) || option.startsWith(token))) {
    return true;
  }
  const maxDist = Math.min(token.length, option.length) <= 4 ? 1 : 2;
  if (Math.abs(token.length - option.length) > maxDist) return false;
  return editDistance(token, option) <= maxDist;
}

/**
 * Score how well free text matches a colour/size option.
 * Higher is better. 0 means no match.
 */
export function scoreOptionMatch(text: string, option: string): number {
  const hay = normalizeOption(text);
  const needle = normalizeOption(option);
  if (!hay || !needle) return 0;
  if (hay === needle) return 100;
  const tokens = tokenize(text);
  if (tokens.some((t) => t === needle)) return 90;
  if (tokens.some((t) => fuzzyTokenMatch(t, needle))) return 80;
  if (hay.includes(needle) || needle.includes(hay)) return 70;
  // Multi-word option vs free text, e.g. "light blue"
  if (needle.includes(" ") && hay.includes(needle)) return 85;
  return 0;
}

function pickBestOption(text: string, options: string[]): string | null {
  if (options.length === 1) return options[0]!;
  if (!options.length) return null;

  let best: string | null = null;
  let bestScore = 0;
  for (const option of options) {
    const score = scoreOptionMatch(text, option);
    if (score > bestScore) {
      bestScore = score;
      best = option;
    }
  }
  return bestScore > 0 ? best : null;
}

/**
 * Resolve colour / size from a free-text WhatsApp reply.
 * Case-insensitive, accepts "teal regular", "Teal, Regular", and light typos.
 */
export function resolveVariant(product: ShopProduct, raw: string | null | undefined): string | null {
  if (!needsVariant(product)) return defaultVariant(product);
  const text = (raw ?? "").trim();
  if (!text) return null;

  const colors = product.colors.map((c) => c.name).filter(Boolean);
  const sizes = (product.sizes ?? []).filter(Boolean);

  let color: string | null = colors.length === 1 ? colors[0]! : null;
  let size: string | null = sizes.length === 1 ? sizes[0]! : null;

  if (colors.length > 1) {
    color = pickBestOption(text, colors);
    if (!color) return null;
  }
  if (sizes.length > 1) {
    size = pickBestOption(text, sizes);
    if (!size) return null;
  }

  return [color, size].filter(Boolean).join(" · ");
}

export { needsVariant, defaultVariant };
