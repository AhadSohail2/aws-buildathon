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
  it("uses polite English and offers escalate to the owner", () => {
    const reply = fallbackReply("Please add a product");
    expect(reply).toMatch(/I cannot currently help with that/i);
    expect(reply).toMatch(/anything else/i);
    expect(reply).toMatch(/owner/i);
    expect(reply).toMatch(/escalate/i);
    expect(reply).not.toMatch(/Maaf/);
  });

  it("stays in English even when the inbound message is Roman Urdu", () => {
    expect(fallbackReply("mujhe stock batao")).toMatch(/I cannot currently help with that/i);
    expect(fallbackReply("mujhe stock batao")).not.toMatch(/Maaf/);
  });
});
