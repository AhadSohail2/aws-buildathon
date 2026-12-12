/** Pakistani mobile in any common format ("0300-1234567", "+92 300 1234567") -> "+92 3XX XXXXXXX". */
export function normalisePkMobile(input: string): string | null {
  const digits = input.replace(/\D/g, "").replace(/^0092/, "").replace(/^92/, "").replace(/^0/, "");
  return /^3\d{9}$/.test(digits) ? `+92 ${digits.slice(0, 3)} ${digits.slice(3)}` : null;
}

/** Digits-only form used by WhatsApp / Evolution ("923001234567"). */
export function toWhatsAppDigits(input: string): string | null {
  const phone = normalisePkMobile(input);
  if (!phone) {
    const digits = input.replace(/\D/g, "");
    if (/^923\d{9}$/.test(digits)) return digits;
    if (/^03\d{9}$/.test(digits)) return `92${digits.slice(1)}`;
    if (/^3\d{9}$/.test(digits)) return `92${digits}`;
    return null;
  }
  return `92${phone.replace(/\D/g, "").slice(-10)}`;
}

/** Match order phones (+92 3…) with WhatsApp digits (923…). */
export function phonesEqual(a: string, b: string): boolean {
  const left = toWhatsAppDigits(a);
  const right = toWhatsAppDigits(b);
  return Boolean(left && right && left === right);
}
