import { describe, expect, it } from "vitest";
import { formatRs, paisaToPkr } from "../src/money";

describe("money", () => {
  it("converts paisa to PKR", () => {
    expect(paisaToPkr(240_000)).toBe(2400);
    expect(paisaToPkr(50)).toBe(0.5);
  });

  it("formats labels", () => {
    expect(formatRs(240_000)).toMatch(/Rs/);
    expect(formatRs(240_000)).toMatch(/2,?400/);
  });
});
