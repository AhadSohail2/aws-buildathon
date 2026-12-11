import { describe, expect, it } from "vitest";
import { autoMap, parseCsv, planImport, rowsToRaw } from "./csv";
import { marginPct, parseColors, parseRupees, parseWeight, slugify, validateProduct } from "./product-input";

describe("product input", () => {
  it("parses rupees into paisa", () => {
    expect(parseRupees("6,450")).toBe(645000);
    expect(parseRupees("Rs 6450.50")).toBe(645050);
    expect(parseRupees("")).toBeNull();
    expect(parseRupees("six")).toBeNaN();
  });

  it("parses weight to grams", () => {
    expect(parseWeight("0.8 kg")).toBe(800);
    expect(parseWeight("800 g")).toBe(800);
    expect(parseWeight("800")).toBe(800);
    expect(parseWeight("heavy")).toBeNaN();
  });

  it("parses colours with optional hex", () => {
    expect(parseColors("Teal #2d6a6a | Brick")).toEqual([
      { name: "Teal", hex: "#2D6A6A" },
      { name: "Brick", hex: "#2D6A6A" },
    ]);
  });

  it("validates and normalises a product", () => {
    const r = validateProduct({ name: " Kashmiri Wool Shawl ", sku: "nw-101", price: "6,450", compareAtPrice: "7500", stock: "37", weightGrams: "0.8kg", status: "active" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toMatchObject({ slug: "kashmiri-wool-shawl", sku: "NW-101", price: 645000, compareAtPrice: 750000, stock: 37, weightGrams: 800 });
  });

  it("reports field errors", () => {
    const r = validateProduct({ name: "x", sku: "bad sku!", price: "0", compareAtPrice: "1" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["name", "price", "sku"]);
  });

  it("computes margin", () => {
    expect(marginPct(645000, 400000)).toBe(38);
    expect(marginPct(645000, null)).toBeNull();
    expect(slugify("Embroidered Khaddar Suit!")).toBe("embroidered-khaddar-suit");
  });
});

describe("CSV import", () => {
  it("parses quoted fields, escaped quotes and CRLF", () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\n\n')).toEqual([["a", "b"], ["x, y", 'say "hi"']]);
  });

  it("auto-matches common header names, including Shopify exports", () => {
    expect(autoMap(["Title", "Variant SKU", "Variant Price", "Variant Inventory Qty", "Body (HTML)"])).toEqual({
      name: 0, sku: 1, price: 2, stock: 3, description: 4,
    });
  });

  it("imports a 48-row file with correct stock and prices", () => {
    const header = "name,sku,price,stock,status,collection";
    const lines = Array.from({ length: 48 }, (_, i) => `"Product ${i + 1}, wool",SKU-${i + 1},"${(1000 + i * 150).toLocaleString("en-US")}",${i * 3},active,Shawls`);
    const rows = parseCsv([header, ...lines].join("\n"));
    const [head, ...body] = rows;
    const plan = planImport(rowsToRaw(body, autoMap(head!)));
    expect(plan.attention).toEqual([]);
    expect(plan.ready).toHaveLength(48);
    expect(plan.ready[0]!.value).toMatchObject({ name: "Product 1, wool", sku: "SKU-1", price: 100000, stock: 0 });
    expect(plan.ready[47]!.value).toMatchObject({ sku: "SKU-48", price: 805000, stock: 141 });
    const totalStock = plan.ready.reduce((s, r) => s + r.value.stock, 0);
    expect(totalStock).toBe(3 * ((47 * 48) / 2));
  });

  it("flags bad rows and duplicate SKUs without dropping good ones", () => {
    const rows = parseCsv("name,sku,price\nGood,A-1,100\nNo price,A-2,\nDupe,A-1,200");
    const [head, ...body] = rows;
    const plan = planImport(rowsToRaw(body, autoMap(head!)));
    expect(plan.ready.map((r) => r.value.sku)).toEqual(["A-1"]);
    expect(plan.attention.map((a) => a.line)).toEqual([3, 4]);
  });
});
