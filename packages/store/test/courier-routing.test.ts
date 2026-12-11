import { describe, expect, it } from "vitest";
import { matchCity, suggestCity } from "../src/courier-routing";

describe("matchCity", () => {
  it("matches exact city names case-insensitively", () => {
    expect(matchCity("lahore")).toBe("Lahore");
    expect(matchCity("Karachi")).toBe("Karachi");
  });

  it("matches known aliases", () => {
    expect(matchCity("isb")).toBe("Islamabad");
    expect(matchCity("khi")).toBe("Karachi");
  });

  it("returns null for empty or unknown input", () => {
    expect(matchCity("")).toBeNull();
    expect(matchCity("Atlantis")).toBeNull();
  });
});

describe("suggestCity", () => {
  it("suggests from a 3-character prefix", () => {
    expect(suggestCity("lah")).toBe("Lahore");
  });

  it("needs at least 3 characters", () => {
    expect(suggestCity("la")).toBeNull();
  });
});
