/** Digits only, with Pakistan default country code when local 03… numbers are given. */
export function normalizePhone(input: string): string {
  let digits = input.replace(/\D/g, "");

  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }

  if (digits.startsWith("0") && digits.length === 11) {
    digits = `92${digits.slice(1)}`;
  }

  if (!digits) {
    throw new Error("Phone number is required");
  }

  if (digits.length < 10 || digits.length > 15) {
    throw new Error("Phone number looks invalid");
  }

  return digits;
}

export function phonesMatch(a: string, b: string): boolean {
  try {
    return normalizePhone(a) === normalizePhone(b);
  } catch {
    return false;
  }
}

export function phoneFromRemoteJid(remoteJid: string): string {
  const user = remoteJid.split("@")[0] ?? remoteJid;
  return normalizePhone(user.replace(/:\d+$/, ""));
}

export function toWhatsAppNumber(phone: string): string {
  return normalizePhone(phone);
}
