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
  it("stays in English when the admin wrote English", () => {
    const reply = fallbackReply("Please add a product");
    expect(reply).toMatch(/Sorry/);
    expect(reply).not.toMatch(/Maaf/);
  });

  it("uses Roman Urdu when the admin wrote Roman Urdu", () => {
    expect(fallbackReply("mujhe stock batao")).toMatch(/Maaf kijiye/);
  });
});
