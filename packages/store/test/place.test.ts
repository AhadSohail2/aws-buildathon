import { describe, expect, it } from "vitest";
import { placeCodOrder } from "../src/orders/place";

describe("placeCodOrder validation", () => {
  it("rejects bad phone before hitting the database", async () => {
    const result = await placeCodOrder("tenant-1", {
      phone: "123",
      name: "Ali",
      address: "House 12 Street 4 Model Town",
      city: "Lahore",
      lines: [{ productId: "p1", variant: "", qty: 1 }],
    });
    expect(result).toEqual({
      ok: false,
      error: "Enter a valid Pakistani mobile number.",
      code: "bad_phone",
    });
  });

  it("rejects short names", async () => {
    const result = await placeCodOrder("tenant-1", {
      phone: "03001234567",
      name: "A",
      address: "House 12 Street 4 Model Town",
      city: "Lahore",
      lines: [{ productId: "p1", variant: "", qty: 1 }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("bad_name");
  });

  it("rejects thin addresses", async () => {
    const result = await placeCodOrder("tenant-1", {
      phone: "03001234567",
      name: "Ali Khan",
      address: "short",
      city: "Lahore",
      lines: [{ productId: "p1", variant: "", qty: 1 }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("bad_address");
  });

  it("rejects unknown cities", async () => {
    const result = await placeCodOrder("tenant-1", {
      phone: "03001234567",
      name: "Ali Khan",
      address: "House 12 Street 4 Model Town",
      city: "Atlantis",
      lines: [{ productId: "p1", variant: "", qty: 1 }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("bad_city");
  });

  it("rejects an empty bag", async () => {
    const result = await placeCodOrder("tenant-1", {
      phone: "03001234567",
      name: "Ali Khan",
      address: "House 12 Street 4 Model Town",
      city: "Lahore",
      lines: [],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("empty");
  });
});
