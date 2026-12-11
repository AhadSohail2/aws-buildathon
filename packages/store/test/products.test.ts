import { describe, expect, it } from "vitest";
import { nextProductSku } from "../src/products";

describe("nextProductSku", () => {
  it("starts at P-0001 when no generated codes exist", () => {
    expect(nextProductSku([])).toBe("P-0001");
    expect(nextProductSku(["DEMO-BLK-M", "NW-101"])).toBe("P-0001");
  });

  it("is one higher than the highest P- code", () => {
    expect(nextProductSku(["P-0001", "P-0002", "DEMO-BLK-M"])).toBe("P-0003");
    expect(nextProductSku(["p-0007", "P-0002"])).toBe("P-0008");
  });
});
