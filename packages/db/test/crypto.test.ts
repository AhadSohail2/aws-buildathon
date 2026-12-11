import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, maskSecret } from "../src/crypto";

const secret = randomBytes(32).toString("base64");

describe("courier key encryption", () => {
  it("round-trips and never stores plaintext", () => {
    const sealed = encryptSecret("postex-live-key-a91f", secret);
    expect(sealed).not.toContain("postex");
    expect(decryptSecret(sealed, secret)).toBe("postex-live-key-a91f");
  });

  it("uses a fresh IV every time", () => {
    expect(encryptSecret("same", secret)).not.toBe(encryptSecret("same", secret));
  });

  it("rejects tampered ciphertext", () => {
    const [iv, tag, data] = encryptSecret("value", secret).split(".");
    const flipped = Buffer.from(data!, "base64");
    flipped[0] = flipped[0]! ^ 1;
    expect(() => decryptSecret([iv, tag, flipped.toString("base64")].join("."), secret)).toThrow();
  });

  it("rejects the wrong key", () => {
    const sealed = encryptSecret("value", secret);
    expect(() => decryptSecret(sealed, randomBytes(32).toString("base64"))).toThrow();
  });

  it("masks to the last four characters", () => {
    expect(maskSecret("a91f")).toBe("••••••••••••a91f");
  });
});
