import { describe, expect, it } from "vitest";
import { buildAdminSystemPrompt } from "../src/prompt";
import { ADMIN_TOOL_CATALOG, WRITE_TOOL_NAMES } from "../src/tools/catalog";

describe("buildAdminSystemPrompt", () => {
  it("covers languages, YES confirmation, and core rules", () => {
    const prompt = buildAdminSystemPrompt("Noor Textiles");
    expect(prompt).toContain("Noor Textiles");
    expect(prompt).toMatch(/Urdu/i);
    expect(prompt).toMatch(/Roman Urdu/i);
    expect(prompt).toMatch(/English/i);
    expect(prompt).toMatch(/YES/i);
    expect(prompt).toMatch(/PKR/);
    expect(prompt).toMatch(/send_whatsapp/);
    expect(prompt).toMatch(/tools/i);
    expect(prompt).toMatch(/Default to polite professional English/i);
    expect(prompt).toMatch(/I cannot help with that right now/i);
    expect(prompt).toMatch(/speak with the owner/i);
    expect(prompt).toMatch(/Name: Cotton kurta/);
    expect(prompt).toMatch(/Price: 2490/);
    expect(prompt).toMatch(/Never ask for a SKU/i);
    expect(prompt).toMatch(/adding a product/i);
    expect(prompt).toMatch(/create_order/);
    expect(prompt).toMatch(/cancel_order/);
    expect(prompt).toMatch(/missing_fields/);
    expect(prompt).toMatch(/supplier/i);
    expect(prompt).toMatch(/not ["']dispatched["']/i);
    expect(prompt).toMatch(/to confirm|packed|booked/i);
  });

  it("lists every catalog tool so the prompt cannot drift", () => {
    const prompt = buildAdminSystemPrompt();
    for (const tool of ADMIN_TOOL_CATALOG) {
      expect(prompt, tool.name).toContain(tool.name);
    }
    for (const name of WRITE_TOOL_NAMES) {
      expect(prompt).toContain(`${name}:`);
    }
  });
});
