import { describe, expect, it } from "vitest";
import { storeThemeStyle } from "./store-theme";

const noor = {
  primary: "#9C3D2A",
  background: "#F7EFE2",
  accent: "#E2A93B",
  secondary: "#2D6A6A",
  onPrimary: "#FFFCF5",
};

describe("storeThemeStyle", () => {
  it("maps a merchant palette to --store-* variables", () => {
    expect(storeThemeStyle(noor)).toEqual({
      "--store-primary": "#9C3D2A",
      "--store-bg": "#F7EFE2",
      "--store-accent": "#E2A93B",
      "--store-secondary": "#2D6A6A",
      "--store-on-primary": "#FFFCF5",
    });
  });

  it("rejects anything that is not a hex colour (merchant input is untrusted)", () => {
    expect(() => storeThemeStyle({ ...noor, primary: "red; background:url(x)" })).toThrow();
    expect(() => storeThemeStyle({ ...noor, accent: "var(--ink)" })).toThrow();
    expect(() => storeThemeStyle({ ...noor, background: "#12345" })).toThrow();
  });
});
