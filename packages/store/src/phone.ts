/** Pakistani mobile in any common format ("0300-1234567", "+92 300 1234567") -> "+92 3XX XXXXXXX". */
export function normalisePkMobile(input: string): string | null {
  const digits = input.replace(/\D/g, "").replace(/^0092/, "").replace(/^92/, "").replace(/^0/, "");
  return /^3\d{9}$/.test(digits) ? `+92 ${digits.slice(0, 3)} ${digits.slice(3)}` : null;
}
