import { describe, expect, it } from "vitest";
import { orderWhere, rangeStart, searchWhere, viewWhere } from "./filter";

describe("order filters", () => {
  it("is empty without filters", () => {
    expect(orderWhere()).toEqual({});
    expect(orderWhere({ view: "all", q: "  " })).toEqual({});
  });

  it("maps tabs to stages", () => {
    expect(viewWhere("ready")).toEqual({ OR: [{ status: "pending", packed: true }] });
    expect(viewWhere("to_confirm")).toEqual({
      OR: [{ status: "pending", packed: false, confirmationStatus: { notIn: ["confirmed", "no_reply"] } }],
    });
    expect(viewWhere("confirmed")).toEqual({
      OR: [{ status: "pending", packed: false, confirmationStatus: "confirmed" }],
    });
    expect(viewWhere("no_reply")).toEqual({
      OR: [{ status: "pending", packed: false, confirmationStatus: "no_reply" }],
    });
    expect(viewWhere("shipping")).toEqual({
      OR: [{ status: "booked" }, { status: "picked_up" }, { status: "in_transit" }, { status: "out_for_delivery" }],
    });
  });

  it("searches by order number and phone however it is typed", () => {
    const byNumber = searchWhere("#4831")!.OR!;
    expect(byNumber).toContainEqual({ number: 4831 });
    expect(searchWhere("0300-7654321")!.OR).toContainEqual({ customerPhone: "+92 300 7654321" });
    expect(searchWhere("Hira")!.OR).toContainEqual({ customerName: { contains: "Hira", mode: "insensitive" } });
  });

  it("ignores an unknown courier and combines the rest", () => {
    const where = orderWhere({ view: "delivered", courier: "dhl" as never, labelId: "lbl_1" });
    expect(where).toEqual({ AND: [{ OR: [{ status: "delivered" }] }, { labels: { some: { labelId: "lbl_1" } } }] });
  });

  it("starts date ranges at midnight Pakistan time", () => {
    const now = new Date("2026-12-02T20:00:00Z"); // 3 Dec 01:00 in Karachi
    expect(rangeStart("today", now)?.toISOString()).toBe("2026-12-02T19:00:00.000Z");
    expect(rangeStart("7d", now)?.toISOString()).toBe("2026-11-26T19:00:00.000Z");
    expect(rangeStart("all", now)).toBeNull();
  });
});

describe("orders URL", async () => {
  const { ordersHref, parseOrdersQuery } = await import("./query");

  it("drops unknown values and keeps links short", () => {
    const q = parseOrdersQuery({ view: "nope", courier: "dhl", range: "forever", label: "a b", page: "-2", q: "  hira " });
    expect(q).toEqual({ view: "all", q: "hira", courier: undefined, labelId: undefined, range: "all", page: 1 });
    expect(ordersHref(q)).toBe("/admin/orders?q=hira");
  });

  it("resets to page 1 when a filter changes", () => {
    const q = parseOrdersQuery({ view: "ready", page: "3" });
    expect(ordersHref(q, { page: 4 })).toBe("/admin/orders?view=ready&page=4");
    expect(ordersHref(q, { courier: "tcs" })).toBe("/admin/orders?view=ready&courier=tcs");
  });
});
