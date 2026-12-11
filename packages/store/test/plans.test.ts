import { describe, expect, it } from "vitest";
import { planFor, productLimitError } from "../src/plans";

describe("plans", () => {
  it("falls back to Starter for unknown plan names", () => {
    expect(planFor("Mystery").name).toBe("Starter plan");
  });

  it("allows products up to the limit and explains the block after it", () => {
    const starter = planFor("Starter plan");
    expect(productLimitError(starter, 49)).toBeNull();
    expect(productLimitError(starter, 50)).toMatch(/allows 50 products \(0 left\)/);
    expect(productLimitError(starter, 40, 20)).toMatch(/10 left/);
  });
});
