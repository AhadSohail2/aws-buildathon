import { describe, expect, it } from "vitest";
import { route } from "./routing";

const cfg = { appHost: "app.crackastore.com", rootDomain: "crackastore.com" };
const go = (host: string, pathname: string, hasSessionCookie = true, search = "") =>
  route({ host, pathname, search, hasSessionCookie }, cfg);

describe("host routing", () => {
  it("serves the admin on the app host", () => {
    expect(go("app.crackastore.com", "/admin/orders")).toEqual({ kind: "next" });
    expect(go("localhost:3000", "/login")).toEqual({ kind: "next" });
  });

  it("sends signed-out admin visits to login, keeping the destination", () => {
    expect(go("app.crackastore.com", "/admin/cod", false, "?x=1")).toEqual({ kind: "redirect", path: "/login?next=%2Fadmin%2Fcod%3Fx%3D1" });
  });

  it("serves the landing page on the bare domain and www", () => {
    expect(go("crackastore.com", "/")).toEqual({ kind: "next" });
    expect(go("www.crackastore.com", "/")).toEqual({ kind: "next" });
    expect(go("crackastore.com", "/login", false, "?next=%2Fadmin")).toEqual({
      kind: "redirect",
      path: "https://app.crackastore.com/login?next=%2Fadmin",
    });
  });

  it("serves sign-in on a single-domain deploy instead of inventing an app. subdomain", () => {
    const one = { appHost: "crackastore.vercel.app", rootDomain: "crackastore.vercel.app" };
    expect(route({ host: "crackastore.vercel.app", pathname: "/login", search: "", hasSessionCookie: false }, one)).toEqual({ kind: "next" });
    expect(route({ host: "www.crackastore.com", pathname: "/login", search: "", hasSessionCookie: false }, { appHost: "crackastore.com", rootDomain: "crackastore.com" })).toEqual({ kind: "next" });
    expect(route({ host: "crackastore-git-main.vercel.app", pathname: "/login", search: "", hasSessionCookie: false }, { appHost: "crackastore.com", rootDomain: "crackastore.com" })).toEqual({ kind: "next" });
    const split = { appHost: "crackastore.vercel.app", rootDomain: "crackastore.com" };
    expect(route({ host: "crackastore.com", pathname: "/login", search: "", hasSessionCookie: false }, split)).toEqual({
      kind: "redirect",
      path: "https://crackastore.vercel.app/login",
    });
  });

  it("rewrites store hosts to /sites/[host]", () => {
    expect(go("noortextiles.crackastore.com", "/")).toEqual({ kind: "rewrite", path: "/sites/noortextiles.crackastore.com" });
    expect(go("NoorTextiles.pk:443", "/products/shawl", true, "?c=teal")).toEqual({
      kind: "rewrite",
      path: "/sites/noortextiles.pk/products/shawl?c=teal",
    });
    expect(go("noortextiles.localhost:3000", "/cart")).toEqual({ kind: "rewrite", path: "/sites/noortextiles.localhost/cart" });
  });

  it("never lets a store host reach the admin or another store", () => {
    expect(go("evil.pk", "/admin")).toEqual({ kind: "rewrite", path: "/sites/evil.pk/__not-found" });
    expect(go("evil.pk", "/sites/noortextiles.crackastore.com/cart")).toEqual({ kind: "rewrite", path: "/sites/evil.pk/__not-found" });
  });

  it("passes framework routes through on store hosts", () => {
    expect(go("noortextiles.crackastore.com", "/_next/data/x.json")).toEqual({ kind: "next" });
    expect(go("noortextiles.crackastore.com", "/media/abc/0123456789abcdef-800.webp")).toEqual({ kind: "next" });
  });
});
