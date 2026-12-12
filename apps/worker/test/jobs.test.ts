import { describe, expect, it } from "vitest";
import { DAILY_SUMMARY_HOUR_PK, pakistanDay } from "../src/jobs";

describe("pakistanDay", () => {
  it("uses Pakistan time (UTC+5) for the day and hour", () => {
    expect(pakistanDay(new Date("2026-12-12T16:30:00Z"))).toEqual({ day: "2026-12-12", hour: 21 });
    // 20:00 UTC is already the next day in Pakistan.
    expect(pakistanDay(new Date("2026-12-12T20:00:00Z"))).toEqual({ day: "2026-12-13", hour: 1 });
  });

  it("is not yet summary time at 15:59 UTC (20:59 PKT)", () => {
    expect(pakistanDay(new Date("2026-12-12T15:59:00Z")).hour).toBeLessThan(DAILY_SUMMARY_HOUR_PK);
  });
});
