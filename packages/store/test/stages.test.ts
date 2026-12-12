import { describe, expect, it } from "vitest";
import { stageWhere } from "../src/orders/filter";
import { AGENT_STATUS_TARGETS, VIEW_STAGES, canMove, stageOf } from "../src/orders/stages";

describe("store stageOf", () => {
  it("maps confirmation snapshot into merchant stages", () => {
    expect(stageOf({ status: "pending", packed: false, confirmationStatus: "pending_send" })).toBe(
      "to_confirm",
    );
    expect(stageOf({ status: "pending", packed: false, confirmationStatus: "needs_admin" })).toBe(
      "to_confirm",
    );
    expect(stageOf({ status: "pending", packed: false, confirmationStatus: "confirmed" })).toBe(
      "confirmed",
    );
    expect(stageOf({ status: "pending", packed: false, confirmationStatus: "no_reply" })).toBe(
      "no_reply",
    );
    expect(stageOf({ status: "pending", packed: true, confirmationStatus: "confirmed" })).toBe("packed");
    expect(stageOf({ status: "booked", packed: true, confirmationStatus: "none" })).toBe("booked");
  });

  it("keeps confirmed and no_reply in their own list filters", () => {
    expect(stageWhere("confirmed")).toEqual({
      status: "pending",
      packed: false,
      confirmationStatus: "confirmed",
    });
    expect(stageWhere("no_reply")).toEqual({
      status: "pending",
      packed: false,
      confirmationStatus: "no_reply",
    });
    expect(VIEW_STAGES.confirmed).toEqual(["confirmed"]);
    expect(VIEW_STAGES.no_reply).toEqual(["no_reply"]);
  });

  it("allows merchant moves the agent may use", () => {
    expect(canMove("to_confirm", "packed")).toBe(true);
    expect(canMove("confirmed", "packed")).toBe(true);
    expect(canMove("packed", "booked")).toBe(true);
    expect(canMove("packed", "to_confirm")).toBe(true);
    expect(canMove("to_confirm", "cancelled")).toBe(true);
  });

  it("limits agent status targets to packed, booked, to_confirm", () => {
    expect([...AGENT_STATUS_TARGETS]).toEqual(["packed", "booked", "to_confirm"]);
    expect(AGENT_STATUS_TARGETS).not.toContain("delivered");
    expect(AGENT_STATUS_TARGETS).not.toContain("cancelled");
  });

  it("refuses shipment shortcuts from to_confirm", () => {
    expect(canMove("to_confirm", "delivered")).toBe(false);
    expect(canMove("to_confirm", "booked")).toBe(false);
  });
});
