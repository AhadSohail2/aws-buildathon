/**
 * Money is stored as integer minor units (paisa for PKR). This is the only
 * place amounts are turned into text; UI renders them through <Money>.
 */

export type CurrencyCode = "PKR" | "AED" | "SAR";

interface CurrencyInfo {
  symbol: string;
  /** Minor units per major unit (100 paisa = 1 rupee). */
  minor: number;
}

const CURRENCIES: Record<CurrencyCode, CurrencyInfo> = {
  PKR: { symbol: "Rs", minor: 100 },
  AED: { symbol: "AED", minor: 100 },
  SAR: { symbol: "SAR", minor: 100 },
};

export interface FormatMoneyOptions {
  currency?: CurrencyCode;
  /** Omit the currency symbol (e.g. inside a column already labelled "Rs"). */
  hideSymbol?: boolean;
}

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * formatMoney(645000) -> "Rs 6,450"
 * formatMoney(645050) -> "Rs 6,450.50"
 * formatMoney(-20000) -> "−Rs 200"
 */
export function formatMoney(amountMinor: number, options: FormatMoneyOptions = {}): string {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new TypeError(`Money amounts must be integer minor units, got ${amountMinor}`);
  }
  const { symbol, minor } = CURRENCIES[options.currency ?? "PKR"];
  const negative = amountMinor < 0;
  const abs = Math.abs(amountMinor);
  const major = Math.floor(abs / minor);
  const rest = abs % minor;

  let text = groupThousands(String(major));
  if (rest !== 0) {
    const width = String(minor - 1).length;
    text += "." + String(rest).padStart(width, "0");
  }
  if (!options.hideSymbol) text = `${symbol} ${text}`;
  return negative ? `−${text}` : text;
}

/** Convert a whole-rupee number (e.g. from a CSV) into paisa. */
export function toMinor(major: number, currency: CurrencyCode = "PKR"): number {
  return Math.round(major * CURRENCIES[currency].minor);
}
