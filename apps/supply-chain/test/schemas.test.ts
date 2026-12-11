import { describe, expect, it } from "vitest";
import { productUpdate, rfqDraftInput, supplierInput, supplierUpdate } from "../lib/supply/schemas";

describe("schemas", () => {
  it("updates leave out fields that were not sent (no defaults)", () => {
    expect(productUpdate.parse({ name: "Blue lawn" })).toEqual({ name: "Blue lawn" });
    expect(supplierUpdate.parse({ city: "Lahore" })).toEqual({ city: "Lahore" });
  });

  it("normalises supplier phone and categories", () => {
    const s = supplierInput.parse({ name: "Ali Traders", phone: "0300-111 0001", city: "Lahore", categories: "Lawn Suits; kameez fabric, lawn suits" });
    expect(s.phone).toBe("+923001110001");
    expect(s.categories).toEqual(["lawn suits", "kameez fabric"]);
    expect(s.language).toBe("roman_urdu");
    expect(() => supplierInput.parse({ name: "X Y", phone: "12345", city: "Lahore" })).toThrow();
  });

  it("refuses a max price below the target", () => {
    const base = { productId: "p1", quantity: 10, neededBy: "2030-01-01", targetPrice: 800 };
    expect(() => rfqDraftInput.parse({ ...base, maxPrice: 700 })).toThrow(/at least the target/);
    expect(rfqDraftInput.parse({ ...base, maxPrice: 900 }).maxRounds).toBe(2);
  });
});
