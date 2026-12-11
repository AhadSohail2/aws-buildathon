import { describe, expect, it } from "vitest";
import { NEXT_STAGES, ORDER_STAGES, VIEW_STAGES, canMove, stageOf, upcomingAfter } from "./status";

describe("order stages", () => {
  it("splits pending into to-confirm and packed", () => {
    expect(stageOf({ status: "pending", packed: false })).toBe("to_confirm");
    expect(stageOf({ status: "pending", packed: true })).toBe("packed");
    expect(stageOf({ status: "in_transit", packed: true })).toBe("in_transit");
  });

  it("only books packed orders and only cancels before pickup", () => {
    expect(canMove("to_confirm", "booked")).toBe(false);
    expect(canMove("packed", "booked")).toBe(true);
    expect(canMove("booked", "cancelled")).toBe(true);
    expect(canMove("picked_up", "cancelled")).toBe(false);
    expect(canMove("delivered", "cancelled")).toBe(false);
  });

  it("treats returned and cancelled as final, delivered can still be returned", () => {
    expect(NEXT_STAGES.returned).toEqual([]);
    expect(NEXT_STAGES.cancelled).toEqual([]);
    expect(NEXT_STAGES.delivered).toEqual(["returned"]);
  });

  it("never moves an order back once it is in transit", () => {
    const courierStages = ["picked_up", "in_transit", "out_for_delivery", "attempt_failed", "delivered", "returned"] as const;
    for (const from of courierStages) {
      expect(NEXT_STAGES[from]).not.toContain("to_confirm");
      expect(NEXT_STAGES[from]).not.toContain("packed");
      expect(NEXT_STAGES[from]).not.toContain("booked");
    }
  });

  it("puts every stage in exactly one list tab", () => {
    const tabbed = Object.values(VIEW_STAGES).flat();
    expect([...tabbed].sort()).toEqual([...ORDER_STAGES].sort());
  });

  it("lists what is still to come after a manual update", () => {
    expect(upcomingAfter("in_transit")).toEqual(["Out for delivery", "Delivered"]);
    expect(upcomingAfter("attempt_failed")).toEqual(["Delivered"]);
    expect(upcomingAfter("delivered")).toEqual([]);
  });
});
