import { describe, expect, it } from "vitest";
import type { BlockType } from "./blocks";
import { ADDABLE_BY_KIND, BLOCK_DEFS, REQUIRED_BY_KIND, TEMPLATE_SLUGS, createBlock, pageKindOf } from "./schema";
import { defaultTemplate } from "./templates";
import { forPage, parseBlocks, parseImage, readBlocks, safeHref, safeLinkHref } from "./validate";

const TENANT = "cmx3wey2n0000a8baz5bxv4nw";
const image = { key: `${TENANT}/4f7dd5b4caa875ab`, width: 1200, height: 800, alt: "Shawl" };

describe("parseBlocks", () => {
  it("keeps known blocks and fields only", () => {
    const [hero] = parseBlocks([
      {
        id: "h1", type: "hero", visible: true, headline: "Hi", subheading: "x", eyebrow: "e", buttonLabel: "Go",
        buttonHref: "/sale", layout: "centered", color: "accent", image, onClick: "alert(1)",
      },
    ]);
    expect(hero).toMatchObject({ id: "h1", type: "hero", headline: "Hi", layout: "centered", color: "accent", buttonHref: "/sale", image });
    expect(hero).not.toHaveProperty("onClick");
  });

  it("round-trips the defaults of every block type unchanged", () => {
    for (const type of Object.keys(BLOCK_DEFS) as BlockType[]) {
      const block = createBlock(type);
      expect(parseBlocks([block])[0], type).toEqual(block);
    }
  });

  it("upgrades blocks saved by the old editor", () => {
    const [hero, reviews, header, featuredOn, featuredOff] = parseBlocks([
      { id: "h", type: "hero", visible: true, headline: "Old", layout: "text-left", color: "primary", image: { name: "a.webp", sizeKb: 84 } },
      { id: "r", type: "reviews", visible: true, title: "Says", reviews: [{ name: "Hira", city: "Lahore", text: "Great" }] },
      { id: "x", type: "header", visible: true, links: [{ label: "Shawls", href: "/collections/shawls" }] },
      { id: "f1", type: "featured", visible: true, title: "New", showViewAll: true, limit: 4 },
      { id: "f2", type: "featured", visible: true, title: "Sale", showViewAll: false, limit: 3 },
    ]);
    expect(hero).toMatchObject({ headline: "Old", image: null, height: "md", secondaryLabel: "" });
    expect(reviews).toMatchObject({ reviews: [{ name: "Hira", city: "Lahore", text: "Great", rating: 5 }], spacing: "md" });
    expect(header).toMatchObject({ links: [{ label: "Shawls", href: "/collections/shawls" }], sticky: true, layout: "left" });
    expect(featuredOn).toMatchObject({ cta: "view-all", showStock: false, showCod: false, columns: "4" });
    expect(featuredOff).toMatchObject({ cta: "none", columns: "3" });
    expect(featuredOn).not.toHaveProperty("showViewAll");
  });

  it("drops unknown types, bad ids, duplicates and second singletons", () => {
    const out = parseBlocks([
      { id: "a", type: "script", src: "https://evil" },
      { id: "<b>", type: "footer", text: "x" },
      { id: "f", type: "footer", text: "one" },
      { id: "f", type: "footer", text: "two" },
      { id: "g", type: "footer", text: "three" },
      { id: "p", type: "__proto__" },
    ]);
    expect(out.map((b) => b.id)).toEqual(["f"]);
  });

  it("coerces invalid enums and clamps long strings", () => {
    const [b] = parseBlocks([{ id: "b", type: "banner", title: "t".repeat(500), text: "", color: "hotpink", overlay: 999 }]);
    expect(b).toMatchObject({ color: "secondary", overlay: 80 });
    expect((b as { title: string }).title).toHaveLength(80);
  });

  it("only accepts this store's images", () => {
    const other = { ...image, key: "othertenant00000/4f7dd5b4caa875ab" };
    const [mine, theirs] = parseBlocks(
      [
        { id: "a", type: "banner", image },
        { id: "b", type: "banner", image: other },
      ],
      { tenantId: TENANT },
    );
    expect((mine as { image: unknown }).image).toEqual(image);
    expect((theirs as { image: unknown }).image).toBeNull();
    expect(parseImage({ key: "../../etc/passwd" })).toBeNull();
  });

  it("cleans links inside lists", () => {
    const [h] = parseBlocks([{ id: "h", type: "header", links: [{ label: "x", href: "javascript:alert(1)" }, { label: "ig", href: "https://instagram.com/noor" }] }]);
    expect((h as { links: unknown }).links).toEqual([{ label: "x", href: "/" }, { label: "ig", href: "https://instagram.com/noor" }]);
  });

  it("rejects non-arrays, but reading stored data never throws", () => {
    expect(() => parseBlocks({})).toThrow();
    expect(readBlocks({ nope: 1 })).toEqual([]);
    expect(readBlocks(null)).toEqual([]);
  });
});

describe("safeHref", () => {
  it.each([
    ["/collections/sale", "/collections/sale"],
    ["//evil.com", "/"],
    ["https://evil.com", "/"],
    ["javascript:alert(1)", "/"],
    ["/a b", "/"],
  ])("%s -> %s", (input, expected) => {
    expect(safeHref(input)).toBe(expected);
  });
});

describe("safeLinkHref", () => {
  it.each([
    ["/pages/returns", "/pages/returns"],
    ["https://instagram.com/noor", "https://instagram.com/noor"],
    ["tel:+923001234567", "tel:+923001234567"],
    ["mailto:hi@noor.pk", "mailto:hi@noor.pk"],
    ["http://insecure.com", "/"],
    ["javascript:alert(1)", "/"],
    ["data:text/html,<script>", "/"],
    ["//evil.com", "/"],
    ["https://evil.com/\"onmouseover=", "/"],
  ])("%s -> %s", (input, expected) => {
    expect(safeLinkHref(input)).toBe(expected);
  });
});

describe("page kinds", () => {
  it("knows templates by slug and content pages by kind", () => {
    expect(pageKindOf(TEMPLATE_SLUGS.product)).toBe("product");
    expect(pageKindOf(TEMPLATE_SLUGS.collection, "template")).toBe("collection");
    expect(pageKindOf("returns", "content")).toBe("content");
    expect(pageKindOf("home", "home")).toBe("home");
  });

  it("keeps only the sections a page may have", () => {
    const blocks = [createBlock("header"), createBlock("hero"), createBlock("product-main"), createBlock("footer")];
    expect(forPage("content", blocks).map((b) => b.type)).toEqual(["hero"]);
    expect(forPage("home", blocks).map((b) => b.type)).toEqual(["header", "hero", "footer"]);
  });

  it("gives a template its main section back, visible", () => {
    const out = forPage("product", [createBlock("faq")]);
    expect(out.map((b) => b.type)).toEqual(["product-main", "faq"]);
    const hidden = forPage("collection", [{ ...createBlock("collection-main"), visible: false }]);
    expect(hidden[0]!.visible).toBe(true);
  });

  it("allows one main section per template", () => {
    const out = parseBlocks([createBlock("product-main"), createBlock("product-main"), createBlock("related"), createBlock("related")]);
    expect(out.map((b) => b.type)).toEqual(["product-main", "related"]);
  });

  it("ships default templates that pass their own rules", () => {
    for (const kind of ["product", "collection"] as const) {
      const blocks = defaultTemplate(kind);
      expect(forPage(kind, parseBlocks(blocks))).toEqual(blocks);
      expect(blocks.some((b) => b.type === REQUIRED_BY_KIND[kind])).toBe(true);
    }
    expect(ADDABLE_BY_KIND.content).not.toContain("header");
  });
});

describe("image crop", () => {
  it("keeps a valid focus point and zoom, clamped", () => {
    expect(parseImage({ ...image, focus: { x: 20, y: 140 }, zoom: 999 })).toEqual({ ...image, focus: { x: 20, y: 100 }, zoom: 300 });
  });

  it("drops the default crop and junk", () => {
    expect(parseImage({ ...image, focus: { x: 50, y: 50 }, zoom: 100 })).toEqual(image);
    expect(parseImage({ ...image, focus: "center", zoom: "2x" })).toEqual(image);
  });

  it("gives older sections the default image layout", () => {
    const [text] = parseBlocks([{ id: "t", type: "imagetext", title: "Story", image }]);
    expect(text).toMatchObject({ imageWidth: "md", imageRatio: "auto", imageFit: "cover" });
    const [hero] = parseBlocks([{ id: "h", type: "hero", headline: "Hi", height: "full", imageRatio: "21/9" }]);
    expect(hero).toMatchObject({ height: "full", imageRatio: "auto" });
  });
});
