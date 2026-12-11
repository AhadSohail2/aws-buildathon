/**
 * Pakistani phone numbers in E.164: +92 followed by 9–10 digits
 * (mobiles are +92 3XX XXXXXXX). Accepts the ways people type them:
 * 0300-1234567, 0300 1234567, 92300…, +92 300 …, 0092300….
 */
export function normalizePkPhone(input: string): string | null {
  let digits = input.replace(/[\s\-().]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("0092")) digits = digits.slice(2);
  if (!/^\d+$/.test(digits)) return null;
  if (digits.startsWith("0")) digits = `92${digits.slice(1)}`;
  else if (digits.startsWith("3") && digits.length === 10) digits = `92${digits}`;
  if (!digits.startsWith("92")) return null;
  const rest = digits.slice(2);
  if (rest.length < 9 || rest.length > 10 || rest.startsWith("0")) return null;
  // Mobile numbers are exactly 10 digits after the country code.
  if (rest.startsWith("3") && rest.length !== 10) return null;
  return `+${digits}`;
}

/** Same number for matching: WhatsApp sends "923001234567" without the plus. */
export function samePhone(a: string, b: string): boolean {
  const na = normalizePkPhone(a) ?? a.replace(/\D/g, "");
  const nb = normalizePkPhone(b) ?? b.replace(/\D/g, "");
  return na === nb;
}
