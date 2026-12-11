import { describe, expect, it } from "vitest";
import { appUrl, loginUrl, safeReturnTo, trustedAppOrigins } from "../src/urls";

const env = {
  BETTER_AUTH_URL: "https://app.crackastore.com/",
  WHATSAPP_APP_URL: "https://whatsapp.crackastore.com",
  SUPPLY_CHAIN_APP_URL: "https://supply.crackastore.com",
  AUTH_TRUSTED_ORIGINS: "https://preview-123.vercel.app, not a url",
};

describe("trustedAppOrigins", () => {
  it("lists the platform (with www twin), every app and extra origins", () => {
    expect(trustedAppOrigins(env)).toEqual([
      "https://app.crackastore.com",
      "https://www.app.crackastore.com",
      "https://whatsapp.crackastore.com",
      "https://supply.crackastore.com",
      "https://preview-123.vercel.app",
    ]);
  });

  it("is empty when nothing is configured", () => {
    expect(trustedAppOrigins({})).toEqual([]);
  });
});

describe("safeReturnTo", () => {
  const allowed = trustedAppOrigins(env);

  it("keeps same-site paths", () => {
    expect(safeReturnTo("/admin/orders?x=1", allowed)).toBe("/admin/orders?x=1");
  });

  it("accepts our other apps", () => {
    expect(safeReturnTo("https://whatsapp.crackastore.com/whatsapp?tab=1", allowed)).toBe(
      "https://whatsapp.crackastore.com/whatsapp?tab=1",
    );
  });

  it("rejects other sites and tricks", () => {
    for (const bad of ["https://evil.com/", "//evil.com", "/\\evil.com", "javascript:alert(1)", "https://whatsapp.crackastore.com.evil.com/"]) {
      expect(safeReturnTo(bad, allowed)).toBe("/admin");
    }
    expect(safeReturnTo(null, allowed, "/start")).toBe("/start");
  });
});

describe("appUrl / loginUrl", () => {
  it("falls back to local dev ports", () => {
    expect(appUrl("whatsapp", {})).toBe("http://localhost:3001");
    expect(appUrl("supplyChain", {})).toBe("http://localhost:3002");
  });

  it("sends signed-out users to the platform with a return address", () => {
    expect(loginUrl("https://whatsapp.crackastore.com/whatsapp", env)).toBe(
      "https://app.crackastore.com/login?next=https%3A%2F%2Fwhatsapp.crackastore.com%2Fwhatsapp",
    );
  });
});
