import { describe, expect, it } from "vitest";
import { buildAdminSystemPrompt } from "../src/prompt";

describe("buildAdminSystemPrompt", () => {
  it("covers languages, tools, and YES confirmation", () => {
    const prompt = buildAdminSystemPrompt("Noor Textiles");
    expect(prompt).toContain("Noor Textiles");
    expect(prompt).toMatch(/Urdu/i);
    expect(prompt).toMatch(/Roman Urdu/i);
    expect(prompt).toMatch(/English/i);
    expect(prompt).toMatch(/YES/i);
    expect(prompt).toMatch(/PKR/);
    expect(prompt).toMatch(/send_whatsapp/);
    expect(prompt).toMatch(/tools/i);
  });
});
