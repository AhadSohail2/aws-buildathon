import { describe, expect, it } from "vitest";
import { AGENT_STATUS_TARGETS, canMove, stageOf } from "../src/orders/stages";

describe("order stages", () => {
  it("maps pending packed flag to merchant stages", () => {
    expect(stageOf({ status: "pending", packed: false })).toBe("to_confirm");
    expect(stageOf({ status: "pending", packed: true })).toBe("packed");
    expect(stageOf({ status: "booked", packed: true })).toBe("booked");
  });

  it("allows merchant moves the agent may use", () => {
    expect(canMove("to_confirm", "packed")).toBe(true);
    expect(canMove("packed", "booked")).toBe(true);
    expect(canMove("packed", "to_confirm")).toBe(true);
    expect(canMove("to_confirm", "cancelled")).toBe(true);
  });

  it("limits agent status targets to packed, booked, to_confirm", () => {
    expect([...AGENT_STATUS_TARGETS]).toEqual(["packed", "booked", "to_confirm"]);
    expect(AGENT_STATUS_TARGETS).not.toContain("delivered");
    expect(AGENT_STATUS_TARGETS).not.toContain("cancelled");
  });

  it("refuses courier shortcuts from to_confirm", () => {
    expect(canMove("to_confirm", "delivered")).toBe(false);
    expect(canMove("to_confirm", "booked")).toBe(false);
  });
});
