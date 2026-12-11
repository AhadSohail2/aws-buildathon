import { describe, expect, it } from "vitest";
import { createAdapter, currentStatus, mapStatus, sandboxTransport, type CourierId, type ShipmentInput } from "../src";

const COURIERS: CourierId[] = ["postex", "tcs", "leopards", "trax"];
const creds = { apiKey: "sandbox-key-1234" };
const shipment: ShipmentInput = {
  orderRef: "4821",
  customer: { name: "Hira Malik", phone: "+92 300 1234567", address: "House 14, Gulberg III", city: "Lahore" },
  codAmount: 665000,
  weightGrams: 800,
  pieces: 1,
};

/** A clock we can move forward. */
function clock(start = Date.UTC(2026, 11, 1, 9)) {
  let t = start;
  return { now: () => new Date(t), advanceHours: (h: number) => (t += h * 3_600_000) };
}

describe.each(COURIERS)("%s adapter", (courier) => {
  it("books and tracks a parcel through to delivered", async () => {
    // Find an order ref the sandbox delivers (not the 1-in-12 failure path).
    for (let ref = 0; ref < 50; ref++) {
      const c = clock();
      const adapter = createAdapter(courier, sandboxTransport(courier, c.now));
      const { trackingNo, labelUrl } = await adapter.book({ ...shipment, orderRef: String(ref) }, creds);
      expect(trackingNo).toMatch(/^[A-Z]+-[0-9A-Z]+\d{6}$/);
      expect(labelUrl).toContain(trackingNo);

      expect(currentStatus(await adapter.track(trackingNo, creds))).toBe("booked");
      c.advanceHours(5);
      expect(currentStatus(await adapter.track(trackingNo, creds))).toBe("picked_up");
      c.advanceHours(6);
      expect(currentStatus(await adapter.track(trackingNo, creds))).toBe("in_transit");
      c.advanceHours(16);
      const out = await adapter.track(trackingNo, creds);
      if (currentStatus(out) !== "out_for_delivery") continue;
      expect(out.at(-1)?.rider?.name).toBeTruthy();
      c.advanceHours(10);
      const done = await adapter.track(trackingNo, creds);
      if (currentStatus(done) === "attempt_failed") continue;
      expect(currentStatus(done)).toBe("delivered");
      // Events come back oldest first.
      const times = done.map((e) => e.at.getTime());
      expect([...times].sort((a, b) => a - b)).toEqual(times);
      return;
    }
    throw new Error("no delivered parcel in 50 tries");
  });

  it("routes failed deliveries to returned", async () => {
    for (let ref = 0; ref < 400; ref++) {
      const c = clock();
      const adapter = createAdapter(courier, sandboxTransport(courier, c.now));
      const { trackingNo } = await adapter.book({ ...shipment, orderRef: `f${ref}` }, creds);
      c.advanceHours(31);
      if (currentStatus(await adapter.track(trackingNo, creds)) !== "attempt_failed") continue;
      c.advanceHours(30);
      expect(currentStatus(await adapter.track(trackingNo, creds))).toBe("returned");
      return;
    }
    throw new Error("no failed parcel in 400 tries");
  });

  it("rejects bad input before calling the courier", async () => {
    const adapter = createAdapter(courier);
    await expect(adapter.book({ ...shipment, weightGrams: 0 }, creds)).rejects.toThrow(/weight/);
    await expect(adapter.book({ ...shipment, codAmount: 12.5 }, creds)).rejects.toThrow(/paisa/);
    await expect(adapter.book({ ...shipment, customer: { ...shipment.customer, phone: "12345" } }, creds)).rejects.toThrow(/phone/);
    await expect(adapter.book(shipment, { apiKey: "" })).rejects.toThrow(/API key/);
  });

  it("verifies credentials", async () => {
    const adapter = createAdapter(courier);
    expect(await adapter.verify(creds)).toBe(true);
    expect(await adapter.verify({ apiKey: "x" })).toBe(false);
  });

  it("rejects unknown tracking numbers", async () => {
    await expect(createAdapter(courier).track("nope", creds)).rejects.toThrow(/unknown tracking/);
    // Real-looking numbers from another system must not be misread as sandbox ones.
    await expect(createAdapter(courier).track("PE-88213094", creds)).rejects.toThrow(/unknown tracking/);
  });
});

describe("status mapping", () => {
  it.each([
    ["postex", "Out For Delivery", "out_for_delivery"],
    ["postex", "Delivery Under Review", "attempt_failed"],
    ["tcs", "Consignee Not Available", "attempt_failed"],
    ["tcs", "RETURNED TO SHIPPER", "returned"],
    ["leopards", "Assign to Courier", "out_for_delivery"],
    ["leopards", "Being Return", "returned"],
    ["trax", "At Destination Hub", "in_transit"],
    ["trax", "Delivered", "delivered"],
  ] as const)("%s: %s -> %s", (courier, raw, expected) => {
    expect(mapStatus(courier, raw)).toBe(expected);
  });

  it("falls back to keywords, then in_transit", () => {
    expect(mapStatus("postex", "Shipment refused by customer")).toBe("attempt_failed");
    expect(mapStatus("tcs", "Something new from TCS")).toBe("in_transit");
  });
});
