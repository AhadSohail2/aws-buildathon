import { describe, expect, it } from "vitest";
import type { Product } from "../data/types";
import { collectionSlug, collectionsOf, productsFor, resolveCollection, searchProducts, sortProducts, whatsappHref } from "./catalog";

const p = (over: Partial<Product>): Product => ({
  id: over.slug ?? "x", tenantId: "t", slug: "x", name: "X", sku: "S", status: "active", variantCount: 1, stock: 5, lowStockAt: 2,
  price: 1000, description: "", images: [], weightGrams: 500, tags: [], sold30d: 0, art: { base: "#000000", stripe: "#ffffff" },
  colors: [], sizes: [], collection: "", createdAt: "2026-12-01T00:00:00.000Z", ...over,
});

const catalog = [
  p({ slug: "shawl", name: "Kashmiri Wool Shawl", collection: "Shawls", price: 6450, compareAtPrice: 7500, sold30d: 140, createdAt: "2026-12-01T00:00:00Z" }),
  p({ slug: "wrap", name: "Pashmina Wrap", collection: "Shawls", price: 8200, sold30d: 70, createdAt: "2026-11-30T00:00:00Z" }),
  p({ slug: "suit", name: "Khaddar Suit", collection: "Suits & Sets", price: 4900, sold30d: 96, createdAt: "2026-11-29T00:00:00Z", tags: ["winter"] }),
  p({ slug: "cap", name: "Wool Cap", collection: "Accessories", status: "draft" }),
];

describe("catalog helpers", () => {
  it("slugs collection names", () => {
    expect(collectionSlug("Suits & Sets")).toBe("suits-and-sets");
    expect(collectionSlug("  Café Shawls ")).toBe("cafe-shawls");
  });

  it("lists each collection once", () => {
    const dupes = [...catalog, p({ slug: "s2", collection: "shawls " })];
    expect(collectionsOf(dupes)).toEqual(["Shawls", "Suits & Sets"]);
  });

  it("picks products by source, active only", () => {
    expect(productsFor(catalog, "newest", "", 10).map((x) => x.slug)).toEqual(["shawl", "wrap", "suit"]);
    expect(productsFor(catalog, "bestsellers", "", 2).map((x) => x.slug)).toEqual(["shawl", "suit"]);
    expect(productsFor(catalog, "sale", "", 10).map((x) => x.slug)).toEqual(["shawl"]);
    expect(productsFor(catalog, "collection", "Suits & Sets", 10).map((x) => x.slug)).toEqual(["suit"]);
  });

  it("resolves collection pages", () => {
    expect(resolveCollection(catalog, "all")?.products).toHaveLength(3);
    expect(resolveCollection(catalog, "shawls")?.title).toBe("Shawls");
    expect(resolveCollection(catalog, "accessories")).toBeNull();
  });

  it("sorts and searches", () => {
    expect(sortProducts(catalog.slice(0, 3), "price-asc").map((x) => x.slug)).toEqual(["suit", "shawl", "wrap"]);
    expect(searchProducts(catalog, "wool").map((x) => x.slug)).toEqual(["shawl"]);
    expect(searchProducts(catalog, "WINTER").map((x) => x.slug)).toEqual(["suit"]);
    expect(searchProducts(catalog, "   ")).toEqual([]);
  });

  it("builds WhatsApp links from Pakistani numbers", () => {
    expect(whatsappHref("+92 300 1234567")).toBe("https://wa.me/923001234567");
    expect(whatsappHref("0300-1234567", "Hi")).toBe("https://wa.me/923001234567?text=Hi");
    expect(whatsappHref("12")).toBeNull();
    expect(whatsappHref(null)).toBeNull();
  });
});
