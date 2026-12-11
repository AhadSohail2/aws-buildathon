import { formatMoney, type CurrencyCode } from "../lib/money";
import { cx } from "../lib/cx";

export interface MoneyProps {
  /** Integer minor units (paisa). */
  amount: number;
  currency?: CurrencyCode;
  /** mono: tables and rows. display: big Fraunces totals. inherit: the surrounding font. */
  variant?: "mono" | "display" | "inherit";
  hideSymbol?: boolean;
  className?: string;
}

/** The single place money becomes text. */
export function Money({ amount, currency, variant = "mono", hideSymbol, className }: MoneyProps) {
  return (
    <span
      className={cx(
        "whitespace-nowrap tabular-nums",
        variant === "mono" && "font-mono",
        variant === "display" && "font-display font-semibold tracking-display",
        className,
      )}
    >
      {formatMoney(amount, { currency, hideSymbol })}
    </span>
  );
}
