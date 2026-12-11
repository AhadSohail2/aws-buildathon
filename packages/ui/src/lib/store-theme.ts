import type { CSSProperties } from "react";

/**
 * A merchant's storefront palette. This is tenant data (stored per tenant),
 * not a platform token. It is injected as --store-* CSS variables on
 * storefront pages only.
 */
export interface StoreTheme {
  primary: string;
  background: string;
  accent: string;
  secondary: string;
  /** Text colour on top of `primary`. */
  onPrimary: string;
}

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** Merchant input is untrusted: only plain hex colours may reach CSS. */
export function isSafeColor(value: string): boolean {
  return HEX.test(value);
}

export function storeThemeStyle(theme: StoreTheme): CSSProperties {
  const entries: Array<[string, string]> = [
    ["--store-primary", theme.primary],
    ["--store-bg", theme.background],
    ["--store-accent", theme.accent],
    ["--store-secondary", theme.secondary],
    ["--store-on-primary", theme.onPrimary],
  ];
  const style: Record<string, string> = {};
  for (const [name, value] of entries) {
    if (!isSafeColor(value)) {
      throw new Error(`Invalid storefront colour for ${name}: ${JSON.stringify(value)}`);
    }
    style[name] = value;
  }
  return style as CSSProperties;
}
