import { describe, expect, it } from "vitest";
import { fallbackReply, replyLanguage } from "../src/language";

describe("replyLanguage", () => {
  it("treats English as English", () => {
    expect(replyLanguage("Please add a cotton kurta for 2490")).toBe("en");
    expect(replyLanguage("How many orders are pending?")).toBe("en");
  });

  it("treats Roman Urdu and Urdu script as Urdu", () => {
    expect(replyLanguage("kitne orders hain")).toBe("ur");
    expect(replyLanguage("mujhe stock batao")).toBe("ur");
    expect(replyLanguage("آرڈر کتنے ہیں")).toBe("ur");
  });
});

describe("fallbackReply", () => {
  it("uses polite English and offers another task or the owner", () => {
    const reply = fallbackReply("Please add a product");
    expect(reply).toMatch(/I cannot help with that right now/i);
    expect(reply).toMatch(/another store task/i);
    expect(reply).toMatch(/owner/i);
    expect(reply).not.toMatch(/Maaf/);
  });

  it("stays in English even when the inbound message is Roman Urdu", () => {
    expect(fallbackReply("mujhe stock batao")).toMatch(/I cannot help with that right now/i);
    expect(fallbackReply("mujhe stock batao")).not.toMatch(/Maaf/);
  });
});
