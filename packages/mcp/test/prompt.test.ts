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
    expect(prompt).toMatch(/entire reply is English/i);
    expect(prompt).toMatch(/Name: Cotton kurta/);
    expect(prompt).toMatch(/Price: 2490/);
    expect(prompt).toMatch(/Never ask for a SKU/i);
    expect(prompt).toMatch(/adding a product/i);
  });
});
