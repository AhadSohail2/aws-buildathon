import { describe, expect, it } from "vitest";
import { deliveryFor } from "../src/delivery";

describe("deliveryFor", () => {
  it("returns zero for an empty bag", () => {
    expect(deliveryFor(0, { fee: 20_000, freeOver: 100_000 })).toBe(0);
  });

  it("applies the flat fee below the free threshold", () => {
    expect(deliveryFor(50_000, { fee: 20_000, freeOver: 100_000 })).toBe(20_000);
  });

  it("waives delivery at or above the free threshold", () => {
    expect(deliveryFor(100_000, { fee: 20_000, freeOver: 100_000 })).toBe(0);
  });

  it("keeps the fee when freeOver is zero", () => {
    expect(deliveryFor(500_000, { fee: 20_000, freeOver: 0 })).toBe(20_000);
  });
});
