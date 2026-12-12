import { describe, expect, it } from "vitest";
import { NEXT_STAGES, ORDER_STAGES, VIEW_STAGES, canMove, stageOf, upcomingAfter } from "./status";

describe("order stages", () => {
  it("splits pending by packed and confirmation status", () => {
    expect(stageOf({ status: "pending", packed: false, confirmationStatus: "none" })).toBe("to_confirm");
    expect(stageOf({ status: "pending", packed: false, confirmationStatus: "awaiting_reply" })).toBe("to_confirm");
    expect(stageOf({ status: "pending", packed: false, confirmationStatus: "confirmed" })).toBe("confirmed");
    expect(stageOf({ status: "pending", packed: false, confirmationStatus: "no_reply" })).toBe("no_reply");
    expect(stageOf({ status: "pending", packed: true, confirmationStatus: "confirmed" })).toBe("packed");
    expect(stageOf({ status: "in_transit", packed: true, confirmationStatus: "confirmed" })).toBe("in_transit");
  });

  it("only books packed orders and only cancels before pickup", () => {
    expect(canMove("to_confirm", "booked")).toBe(false);
    expect(canMove("confirmed", "booked")).toBe(false);
    expect(canMove("no_reply", "booked")).toBe(false);
    expect(canMove("packed", "booked")).toBe(true);
    expect(canMove("booked", "cancelled")).toBe(true);
    expect(canMove("picked_up", "cancelled")).toBe(false);
    expect(canMove("delivered", "cancelled")).toBe(false);
  });

  it("allows customer confirmation stages before packing", () => {
    expect(canMove("to_confirm", "confirmed")).toBe(true);
    expect(canMove("to_confirm", "no_reply")).toBe(true);
    expect(canMove("confirmed", "packed")).toBe(true);
    expect(canMove("no_reply", "packed")).toBe(true);
    expect(canMove("no_reply", "confirmed")).toBe(true);
  });

  it("does not allow packing or confirming a cancelled order", () => {
    expect(canMove("cancelled", "packed")).toBe(false);
    expect(canMove("cancelled", "confirmed")).toBe(false);
    expect(canMove("cancelled", "to_confirm")).toBe(false);
  });

  it("treats returned and cancelled as final, delivered can still be returned", () => {
    expect(NEXT_STAGES.returned).toEqual([]);
    expect(NEXT_STAGES.cancelled).toEqual([]);
    expect(NEXT_STAGES.delivered).toEqual(["returned"]);
  });

  it("never moves an order back once a courier has it", () => {
    const courierStages = ["picked_up", "in_transit", "out_for_delivery", "attempt_failed", "delivered", "returned"] as const;
    for (const from of courierStages) {
      expect(NEXT_STAGES[from]).not.toContain("to_confirm");
      expect(NEXT_STAGES[from]).not.toContain("confirmed");
      expect(NEXT_STAGES[from]).not.toContain("no_reply");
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
