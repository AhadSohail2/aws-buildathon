import { describe, expect, it } from "vitest";
import { CITIES, matchCity, suggestCity } from "../src/cities";

describe("matchCity", () => {
  it("matches exact city names case-insensitively", () => {
    expect(matchCity("lahore")).toBe("Lahore");
    expect(matchCity("KARACHI")).toBe("Karachi");
  });

  it("matches known aliases", () => {
    expect(matchCity("khi")).toBe("Karachi");
    expect(matchCity("isb")).toBe("Islamabad");
    expect(matchCity("pindi")).toBe("Rawalpindi");
  });

  it("returns null for unknown cities", () => {
    expect(matchCity("")).toBeNull();
    expect(matchCity("Atlantis")).toBeNull();
  });
});

describe("suggestCity", () => {
  it("suggests from a 3-letter prefix", () => {
    expect(suggestCity("Lah")).toBe("Lahore");
  });

  it("needs at least 3 characters", () => {
    expect(suggestCity("La")).toBeNull();
  });
});

describe("CITIES", () => {
  it("includes major courier cities", () => {
    expect(CITIES).toContain("Lahore");
    expect(CITIES).toContain("Karachi");
  });
});
