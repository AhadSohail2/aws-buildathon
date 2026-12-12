import { describe, expect, it } from "vitest";
import { normalizeMediaPayload } from "../src/evolution/client";

describe("normalizeMediaPayload", () => {
  it("leaves https URLs unchanged", () => {
    const url = "https://cdn.example.com/posts/abc.jpg";
    expect(normalizeMediaPayload(url)).toBe(url);
  });

  it("strips a data URL prefix and whitespace inside base64", () => {
    expect(normalizeMediaPayload("data:image/png;base64,YWJj\nZGVm")).toBe("YWJjZGVm");
  });

  it("trims raw base64", () => {
    expect(normalizeMediaPayload("  YWJj  ")).toBe("YWJj");
  });

  it("returns empty for blank input", () => {
    expect(normalizeMediaPayload("   ")).toBe("");
  });
});
