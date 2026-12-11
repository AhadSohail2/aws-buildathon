import { describe, expect, it } from "vitest";
import { normalisePkMobile } from "../src/phone";

describe("normalisePkMobile", () => {
  it.each([
    ["0300-1234567", "+92 300 1234567"],
    ["+92 300 1234567", "+92 300 1234567"],
    ["923001234567", "+92 300 1234567"],
    ["00923001234567", "+92 300 1234567"],
  ])("%s", (input, out) => expect(normalisePkMobile(input)).toBe(out));

  it("rejects landlines and short numbers", () => {
    expect(normalisePkMobile("042 35761234")).toBeNull();
    expect(normalisePkMobile("300123")).toBeNull();
  });
});
