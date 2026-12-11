import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * AES-256-GCM for merchant courier credentials. Stored as
 * base64(iv).base64(tag).base64(ciphertext). The key comes from
 * COURIER_KEY_SECRET (32 random bytes, base64) and never reaches the browser.
 */

function key(secret = process.env.COURIER_KEY_SECRET): Buffer {
  if (!secret) throw new Error("COURIER_KEY_SECRET is not set");
  const buf = Buffer.from(secret, "base64");
  if (buf.length !== 32) throw new Error("COURIER_KEY_SECRET must be 32 bytes (base64)");
  return buf;
}

export function encryptSecret(plaintext: string, secret?: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(secret), iv);
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, data].map((b) => b.toString("base64")).join(".");
}

export function decryptSecret(payload: string, secret?: string): string {
  const [iv, tag, data] = payload.split(".").map((p) => Buffer.from(p, "base64"));
  if (!iv || !tag || !data) throw new Error("Malformed secret payload");
  const decipher = createDecipheriv("aes-256-gcm", key(secret), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

/** "••••••••••••a91f" from the last 4 characters. */
export function maskSecret(last4: string): string {
  return "•".repeat(12) + last4;
}
