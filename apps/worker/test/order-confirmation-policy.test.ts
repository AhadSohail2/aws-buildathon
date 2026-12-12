import { describe, expect, it } from "vitest";
import {
  canAutoCancelParcel,
  canPackParcel,
  customerConfirmSetsPacked,
  isNoReplyDue,
  isReminderDue,
  shouldRestartSilenceClock,
  silenceDeadlines,
} from "@crackastore/store";

/**
 * Worker-facing contract tests: timers and transition rules the confirmation
 * jobs rely on (no Evolution / no live model).
 */
describe("worker confirmation contracts", () => {
  it("keeps reminder at 3h and no-reply at 6h from the same origin", () => {
    const from = new Date("2026-12-12T10:00:00.000Z");
    const { remindAt, noReplyAt } = silenceDeadlines(from);
    const row = {
      status: "awaiting_reply" as const,
      remindAt,
      noReplyAt,
      reminderSentAt: null,
    };
    expect(isReminderDue(row, remindAt)).toBe(true);
    expect(isNoReplyDue(row, noReplyAt)).toBe(true);
    expect(isNoReplyDue({ ...row, status: "reminded", remindAt: null, reminderSentAt: remindAt }, noReplyAt)).toBe(
      true,
    );
  });

  it("restarts the clock only for questions and address changes", () => {
    expect(shouldRestartSilenceClock("question")).toBe(true);
    expect(shouldRestartSilenceClock("change_address")).toBe(true);
    expect(shouldRestartSilenceClock("confirm")).toBe(false);
    expect(shouldRestartSilenceClock("cancel")).toBe(false);
    expect(shouldRestartSilenceClock("escalate")).toBe(false);
  });

  it("never equates customer confirm with packing, and never packs cancelled", () => {
    expect(customerConfirmSetsPacked()).toBe(false);
    expect(canPackParcel("cancelled")).toBe(false);
    expect(canAutoCancelParcel("booked")).toBe(false);
    expect(canAutoCancelParcel("pending")).toBe(true);
  });
});
