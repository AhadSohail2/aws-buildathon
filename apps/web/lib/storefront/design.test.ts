import { describe, expect, it } from "vitest";
import {
  DEFAULT_DESIGN,
  FEATURED_THEME_IDS,
  FONT_KEYS,
  FONT_PAIRS,
  STORE_THEMES,
  applyStoreTheme,
  featuredStoreThemes,
  matchStoreTheme,
  moreStoreThemes,
  normaliseSocial,
  normaliseWhatsappNumber,
  parseDesign,
  parseTheme,
  storeLookAttrs,
  storeLookStyle,
} from "./design";

const theme = { primary: "#9C3D2A", background: "#F7EFE2", accent: "#E2A93B", secondary: "#2D6A6A", onPrimary: "#FFFCF5" };

describe("parseDesign", () => {
  it("fills defaults for missing or bad input", () => {
    expect(parseDesign(null)).toEqual(DEFAULT_DESIGN);
    expect(parseDesign({ headingFont: "comic-sans", corners: "wobbly", logoHeight: 5000, inputStyle: "neon" })).toMatchObject({
      headingFont: "fraunces", corners: "round", logoHeight: 120, inputStyle: "outline",
    });
  });

  it("keeps valid choices", () => {
    const d = {
      headingFont: "bodoni", bodyFont: "jost", headingWeight: "bold", headingCase: "upper", headingSize: "lg", textSize: "sm",
      corners: "sharp", buttons: "square", buttonStyle: "outline", buttonSize: "lg", buttonCase: "upper",
      inputStyle: "underline", inputCorners: "pill", logoHeight: 60, logoMobileHeight: 28, footerLogo: false,
      cardAspect: "portrait", saleBadge: false,
    };
    expect(parseDesign(d)).toMatchObject(d);
  });

  it("reads the font pairs saved by the first theme panel", () => {
    expect(parseDesign({ fonts: "modern" })).toMatchObject({ headingFont: "space-grotesk", bodyFont: "inter" });
    expect(parseDesign({ fonts: "modern", headingFont: "lora" })).toMatchObject({ headingFont: "lora", bodyFont: "inter" });
  });

  it("gives older stores a phone logo size that fits", () => {
    expect(parseDesign({ logoHeight: 90 }).logoMobileHeight).toBe(40);
    expect(parseDesign({ logoHeight: 24 }).logoMobileHeight).toBe(24);
  });

  it("only accepts this store's logo and icon", () => {
    const tenant = "cmx3wey2n0000a8baz5bxv4nw";
    const image = { key: `${tenant}/4f7dd5b4caa875ab`, width: 512, height: 512, alt: "" };
    expect(parseDesign({ favicon: image, logo: image }, { tenantId: tenant })).toMatchObject({ favicon: image, logo: image });
    expect(parseDesign({ favicon: image }, { tenantId: "someoneelse0000000000000" }).favicon).toBeNull();
  });
});

describe("themes", () => {
  it("ships themes whose every setting survives validation", () => {
    for (const t of STORE_THEMES) {
      const look = applyStoreTheme({ theme, design: DEFAULT_DESIGN }, t);
      expect(parseDesign(look.design), t.id).toEqual(look.design);
      expect(parseTheme(look.theme), t.id).toEqual(look.theme);
      // Duplicate looks (e.g. general/classic) resolve to the first matching id.
      const matched = STORE_THEMES.find((x) => x.id === matchStoreTheme(look));
      expect(matched, t.id).toBeDefined();
      expect(matched!.theme, t.id).toEqual(t.theme);
      expect(matched!.style, t.id).toEqual(t.style);
    }
    expect(new Set(STORE_THEMES.map((t) => t.id)).size).toBe(STORE_THEMES.length);
  });

  it("leads with Linen, Blush, Seafoam and Olive", () => {
    expect(FEATURED_THEME_IDS).toEqual(["linen", "blush", "seafoam", "olive"]);
    expect(featuredStoreThemes().map((t) => t.id)).toEqual([...FEATURED_THEME_IDS]);
    expect(moreStoreThemes().some((t) => t.id === "classic")).toBe(true);
    expect(moreStoreThemes().some((t) => t.id === "bold")).toBe(true);
    expect(moreStoreThemes().some((t) => FEATURED_THEME_IDS.includes(t.id as (typeof FEATURED_THEME_IDS)[number]))).toBe(false);
  });

  it("keeps the merchant's logo, icon, social links and WhatsApp button when applying a theme", () => {
    const logo = { key: "cmx3wey2n0000a8baz5bxv4nw/4f7dd5b4caa875ab", width: 400, height: 100, alt: "Noor" };
    const whatsappButton = { enabled: true, message: "Hi!", number: "03001234567" };
    const mine = {
      ...DEFAULT_DESIGN,
      logo,
      favicon: logo,
      logoHeight: 50,
      social: { ...DEFAULT_DESIGN.social, instagram: "https://instagram.com/noor" },
      whatsappButton,
    };
    const out = applyStoreTheme({ theme, design: mine }, STORE_THEMES.find((t) => t.id === "luxe")!);
    expect(out.design).toMatchObject({
      logo, favicon: logo, logoHeight: 50, social: mine.social, whatsappButton, headingFont: "cormorant",
    });
  });

  it("parses the floating WhatsApp button and rejects bad numbers", () => {
    expect(parseDesign({
      whatsappButton: { enabled: true, message: "  Order please  ", number: "0300 1234567" },
    }).whatsappButton).toEqual({ enabled: true, message: "Order please", number: "0300 1234567" });
    expect(parseDesign({ whatsappButton: { enabled: true, number: "123" } }).whatsappButton).toEqual({
      enabled: true, message: "", number: "",
    });
  });

  it("only pairs real fonts", () => {
    for (const p of FONT_PAIRS) expect(FONT_KEYS).toEqual(expect.arrayContaining([p.heading, p.body]));
  });
});

describe("normaliseSocial", () => {
  it.each([
    ["instagram", "@noor.textiles", "https://instagram.com/noor.textiles"],
    ["instagram", "instagram.com/noor", "https://instagram.com/noor"],
    ["tiktok", "noorpk", "https://tiktok.com/@noorpk"],
    ["facebook", "https://evil.com/noor", ""],
    ["youtube", "javascript:alert(1)", ""],
  ] as const)("%s %s", (kind, input, expected) => {
    expect(normaliseSocial(kind, input)).toBe(expected);
  });
});

describe("normaliseWhatsappNumber", () => {
  it.each([
    ["0300 1234567", "0300 1234567"],
    ["+92 300 1234567", "+92 300 1234567"],
    ["123", ""],
    ["javascript:alert(1)", ""],
    ["", ""],
  ] as const)("%s", (input, expected) => {
    expect(normaliseWhatsappNumber(input)).toBe(expected);
  });
});

describe("parseTheme / storeLookStyle", () => {
  it("rejects non-hex colours", () => {
    expect(() => parseTheme({ ...theme, primary: "red; background:url(x)" })).toThrow();
    expect(parseTheme({ ...theme, primary: "nope" }, theme)).toEqual(theme);
  });

  it("maps fonts, type, corners, buttons and inputs to variables", () => {
    const design = {
      ...DEFAULT_DESIGN, headingFont: "space-grotesk" as const, bodyFont: "inter" as const, corners: "sharp" as const, buttons: "square" as const,
      headingSize: "lg" as const, headingCase: "upper" as const, buttonSize: "lg" as const, inputCorners: "pill" as const, buttonStyle: "outline" as const,
    };
    const style = storeLookStyle({ theme, design }) as Record<string, string>;
    expect(style["--store-primary"]).toBe("#9C3D2A");
    expect(style["--font-source-serif"]).toBe("var(--font-s-space-grotesk)");
    expect(style["--font-hanken"]).toBe("var(--font-s-inter)");
    expect(style["--font-fraunces"]).toBe("var(--font-s-space-grotesk)");
    expect(style["--font-dm-sans"]).toBe("var(--font-s-inter)");
    expect(style["--shape-card"]).toBe("0px");
    expect(style["--shape-pill"]).toBe("0px");
    expect(style["--shape-input"]).toBe("999px");
    expect(style["--text-heading"]).toBe("32.5px");
    expect(style["--text-md"]).toBe("15px");
    expect(style["--store-heading-case"]).toBe("uppercase");
    expect(style["--store-btn-h"]).toBe("3.5rem");
    expect(storeLookAttrs(design)).toMatchObject({ "data-buttons": "outline", "data-inputs": "outline" });
  });

  it("never points a font variable back at itself", () => {
    for (const k of FONT_KEYS) {
      const style = storeLookStyle({ theme, design: { ...DEFAULT_DESIGN, headingFont: k, bodyFont: k } }) as Record<string, string>;
      expect(style["--font-source-serif"]).not.toMatch(/--font-(source-serif|hanken|fraunces|dm-sans)\)/);
      expect(style["--font-hanken"]).not.toMatch(/--font-(source-serif|hanken|fraunces|dm-sans)\)/);
      expect(style["--font-fraunces"]).not.toMatch(/--font-(source-serif|hanken|fraunces|dm-sans)\)/);
      expect(style["--font-dm-sans"]).not.toMatch(/--font-(source-serif|hanken|fraunces|dm-sans)\)/);
    }
  });
});
