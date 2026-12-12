import { describe, expect, it } from "vitest";
import { stageWhere } from "../src/orders/filter";
import { VIEW_STAGES, stageOf } from "../src/orders/stages";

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
});
