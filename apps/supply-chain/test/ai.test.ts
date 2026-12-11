import { afterEach, describe, expect, it, vi } from "vitest";
import { aiEnabled, keepsNumbers, parseReply, polishSupplierMessage } from "../lib/supply/ai";

afterEach(() => vi.unstubAllEnvs());

describe("keepsNumbers", () => {
  it("accepts a rewrite with the same numbers in any script or format", () => {
    expect(keepsNumbers("200 pcs, Rs 790, delivery Rs 1,000 by 02:53", "Bhai 200 piece chahiye, 790 rate, delivery 1000, 2:53 tak")).toBe(true);
    expect(keepsNumbers("200 پیس", "۲۰۰ پیس چاہئیں")).toBe(true);
  });

  it("rejects a rewrite that drops or changes a number", () => {
    expect(keepsNumbers("Kya aap Rs 790 tak kar sakte hain?", "Kya aap Rs 780 tak kar sakte hain?")).toBe(false);
    expect(keepsNumbers("200 pcs at 790", "pcs at 790")).toBe(false);
    expect(keepsNumbers("790 and 790", "790 only")).toBe(false);
  });
});

describe("without an AI key", () => {
  it("is off and falls back to the rules", async () => {
    vi.stubEnv("AI_API_KEY", "");
    expect(aiEnabled()).toBe(false);
    const r = await parseReply("bhai 790 final hai, 3 din mein delivery", { quantity: 200 });
    expect(r.parsedBy).toBe("rules");
    expect(r.unitPrice).toBe(79000);
    expect(r.isFinalOffer).toBe(true);
    expect(await polishSupplierMessage("Rs 790 per piece")).toBe("Rs 790 per piece");
  });

  it("can be switched off even with a key", () => {
    vi.stubEnv("AI_API_KEY", "sk-test");
    vi.stubEnv("SUPPLY_AI", "off");
    expect(aiEnabled()).toBe(false);
  });
});
