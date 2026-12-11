/** Prices are stored in paisa (1 rupee = 100 paisa), like the rest of the platform. */

export function toPaisa(rupees: number): number {
  return Math.round(rupees * 100);
}

export function toRupees(paisa: number): number {
  return paisa / 100;
}

/** "Rs 162,000" (no decimals unless there are paisa). */
export function formatRs(paisa: number | null | undefined): string {
  if (paisa == null) return "—";
  const rupees = paisa / 100;
  const whole = Number.isInteger(rupees);
  return `Rs ${rupees.toLocaleString("en-PK", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}
