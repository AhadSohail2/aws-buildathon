import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "crypto";

/**
 * AES-256-GCM encryption for sensitive values at rest (e.g. social access tokens).
 *
 * Stored format: `enc:v1:<ivHex>:<authTagHex>:<cipherTextHex>`
 * The `enc:` prefix lets `decrypt` distinguish encrypted values from legacy
 * plaintext that may already exist in the database, so we never break on reads.
 */

const PREFIX = "enc:v1";
const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // 96-bit nonce, recommended for GCM
const KEY_LENGTH = 32; // 256-bit key

/**
 * Resolve the 32-byte key from the ENCRYPTION_KEY env var.
 * Accepts a 64-char hex string or a base64 string that decodes to 32 bytes.
 */
function getKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY;
  if (!raw) {
    throw new Error(
      "Missing ENCRYPTION_KEY. Set a 32-byte key (64 hex chars) in your environment."
    );
  }

  let key: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    key = Buffer.from(raw, "hex");
  } else {
    key = Buffer.from(raw, "base64");
  }

  if (key.length !== KEY_LENGTH) {
    throw new Error(
      `ENCRYPTION_KEY must decode to ${KEY_LENGTH} bytes (got ${key.length}). ` +
        `Generate one with: openssl rand -hex 32`
    );
  }

  return key;
}

/**
 * Encrypt a UTF-8 string. Returns the prefixed, self-describing payload.
 */
export function encrypt(plainText: string): string {
  const key = getKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);

  const cipherText = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    PREFIX,
    iv.toString("hex"),
    authTag.toString("hex"),
    cipherText.toString("hex"),
  ].join(":");
}

/**
 * Decrypt a payload produced by `encrypt`.
 * If the value is not in the encrypted format (legacy plaintext), it is
 * returned unchanged so existing rows keep working.
 */
export function decrypt(payload: string): string {
  if (!isEncrypted(payload)) {
    return payload;
  }

  const parts = payload.split(":");
  // ["enc", "v1", ivHex, tagHex, cipherHex]
  if (parts.length !== 5) {
    throw new Error("Malformed encrypted payload.");
  }

  const [, , ivHex, tagHex, cipherHex] = parts;
  const key = getKey();
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));

  const plain = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, "hex")),
    decipher.final(),
  ]);

  return plain.toString("utf8");
}

/**
 * True if the value is in our encrypted format.
 */
export function isEncrypted(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(`${PREFIX}:`);
}
