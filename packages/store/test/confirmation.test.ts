import { describe, expect, it } from "vitest";
import {
  NO_REPLY_AFTER_MS,
  OPEN_CONFIRMATION_STATUSES,
  REMIND_AFTER_MS,
  extractOrderNumberHint,
  silenceDeadlines,
} from "../src/orders/confirmation";
import { normalisePkMobile, phonesEqual, toWhatsAppDigits } from "../src/phone";

describe("silenceDeadlines", () => {
  it("schedules reminder at 3h and no-reply at 6h", () => {
    const from = new Date("2026-12-12T00:00:00.000Z");
    const { remindAt, noReplyAt } = silenceDeadlines(from);
    expect(remindAt.getTime() - from.getTime()).toBe(REMIND_AFTER_MS);
    expect(noReplyAt.getTime() - from.getTime()).toBe(NO_REPLY_AFTER_MS);
    expect(REMIND_AFTER_MS).toBe(3 * 60 * 60 * 1000);
    expect(NO_REPLY_AFTER_MS).toBe(6 * 60 * 60 * 1000);
  });
});

describe("open confirmation statuses", () => {
  it("keeps confirmed and cancelled closed for inbound routing", () => {
    expect(OPEN_CONFIRMATION_STATUSES).not.toContain("confirmed");
    expect(OPEN_CONFIRMATION_STATUSES).not.toContain("cancelled");
    expect(OPEN_CONFIRMATION_STATUSES).toContain("awaiting_reply");
    expect(OPEN_CONFIRMATION_STATUSES).toContain("reminded");
    expect(OPEN_CONFIRMATION_STATUSES).toContain("needs_admin");
    expect(OPEN_CONFIRMATION_STATUSES).toContain("no_reply");
  });
});

describe("phone matching for confirmations", () => {
  it("normalises store and WhatsApp forms to the same digits", () => {
    expect(normalisePkMobile("923001234567")).toBe("+92 300 1234567");
    expect(toWhatsAppDigits("+92 300 1234567")).toBe("923001234567");
    expect(phonesEqual("+92 300 1234567", "923001234567")).toBe(true);
    expect(phonesEqual("0300-1234567", "923001234567")).toBe(true);
  });
});

describe("extractOrderNumberHint", () => {
  it("reads order numbers from common customer phrasings", () => {
    expect(extractOrderNumberHint("order #1001 confirm")).toBe(1001);
    expect(extractOrderNumberHint("Order 4820 please")).toBe(4820);
    expect(extractOrderNumberHint("#4819")).toBe(4819);
    expect(extractOrderNumberHint("haan")).toBeNull();
  });
});
