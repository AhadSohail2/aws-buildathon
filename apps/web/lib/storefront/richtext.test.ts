import { describe, expect, it } from "vitest";
import { parseInline, parseRichText, plainText, safeLink } from "./richtext";

describe("rich text", () => {
  it("parses headings, paragraphs and lists", () => {
    const nodes = parseRichText("## Returns\n\nWe accept returns\nwithin 7 days.\n\n- Unworn\n- With tags\n\n1. Message us\n2. Hand to rider");
    expect(nodes.map((n) => n.t)).toEqual(["h2", "p", "ul", "ol"]);
    expect(nodes[1]).toEqual({ t: "p", c: [{ t: "text", v: "We accept returns within 7 days." }] });
  });

  it("parses bold, italic and safe links", () => {
    expect(parseInline("**Free** *delivery* over [Rs 10,000](/collections/all)")).toEqual([
      { t: "strong", c: [{ t: "text", v: "Free" }] },
      { t: "text", v: " " },
      { t: "em", c: [{ t: "text", v: "delivery" }] },
      { t: "text", v: " over " },
      { t: "link", href: "/collections/all", c: [{ t: "text", v: "Rs 10,000" }] },
    ]);
  });

  it("never produces unsafe links or HTML", () => {
    expect(parseInline("[x](javascript:alert(1))")).toEqual([{ t: "text", v: "x" }, { t: "text", v: ")" }]);
    expect(safeLink("//evil.com")).toBeNull();
    expect(safeLink("data:text/html,hi")).toBeNull();
    expect(safeLink("https://wa.me/923001234567")).toBe("https://wa.me/923001234567");
    // HTML stays literal text; React escapes it.
    expect(parseRichText("<script>alert(1)</script>")).toEqual([{ t: "p", c: [{ t: "text", v: "<script>alert(1)</script>" }] }]);
  });

  it("builds plain text for previews", () => {
    expect(plainText("## Size guide\n\n**Regular** fits most.", 30)).toBe("Size guide Regular fits most.");
  });
});
