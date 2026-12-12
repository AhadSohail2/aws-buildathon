import { describe, expect, it } from "vitest";
import {
  NO_REPLY_AFTER_MS,
  REMIND_AFTER_MS,
  silenceDeadlines,
} from "../src/orders/confirmation";
import {
  canAutoCancelParcel,
  canPackParcel,
  customerConfirmSetsPacked,
  isNoReplyDue,
  isReminderDue,
  restartedSilenceDeadlines,
  shouldRestartSilenceClock,
} from "../src/orders/confirmation-policy";
import { stageOf } from "../src/orders/stages";

describe("silence clock policy", () => {
  const sentAt = new Date("2026-12-12T00:00:00.000Z");
  const { remindAt, noReplyAt } = silenceDeadlines(sentAt);

  it("is due for reminder at 3h while awaiting reply", () => {
    const row = {
      status: "awaiting_reply" as const,
      remindAt,
      noReplyAt,
      reminderSentAt: null,
    };
    expect(isReminderDue(row, new Date(remindAt.getTime() - 1))).toBe(false);
    expect(isReminderDue(row, remindAt)).toBe(true);
    expect(isReminderDue(row, noReplyAt)).toBe(true);
  });

  it("does not remind again after reminderSentAt is set", () => {
    expect(
      isReminderDue(
        {
          status: "awaiting_reply",
          remindAt,
          noReplyAt,
          reminderSentAt: remindAt,
        },
        noReplyAt,
      ),
    ).toBe(false);
  });

  it("marks no-reply at 6h from the original send, even after a reminder", () => {
    const awaiting = {
      status: "awaiting_reply" as const,
      remindAt,
      noReplyAt,
      reminderSentAt: null,
    };
    const reminded = {
      status: "reminded" as const,
      remindAt: null,
      noReplyAt,
      reminderSentAt: remindAt,
    };
    expect(isNoReplyDue(awaiting, new Date(noReplyAt.getTime() - 1))).toBe(false);
    expect(isNoReplyDue(awaiting, noReplyAt)).toBe(true);
    expect(isNoReplyDue(reminded, noReplyAt)).toBe(true);
    // Reminder does not push the 6h deadline.
    expect(noReplyAt.getTime() - sentAt.getTime()).toBe(NO_REPLY_AFTER_MS);
  });

  it("restarts a fresh 3h / 6h clock from the reply time", () => {
    const replyAt = new Date("2026-12-12T04:00:00.000Z");
    const next = restartedSilenceDeadlines(replyAt);
    expect(next.remindAt.getTime() - replyAt.getTime()).toBe(REMIND_AFTER_MS);
    expect(next.noReplyAt.getTime() - replyAt.getTime()).toBe(NO_REPLY_AFTER_MS);
    expect(shouldRestartSilenceClock("question")).toBe(true);
    expect(shouldRestartSilenceClock("change_address")).toBe(true);
    expect(shouldRestartSilenceClock("confirm")).toBe(false);
    expect(shouldRestartSilenceClock("cancel")).toBe(false);
    expect(shouldRestartSilenceClock("escalate")).toBe(false);
  });
});

describe("confirm / cancel / pack rules", () => {
  it("customer confirm does not pack the order", () => {
    expect(customerConfirmSetsPacked()).toBe(false);
    expect(
      stageOf({
        status: "pending",
        packed: false,
        confirmationStatus: "confirmed",
      }),
    ).toBe("confirmed");
    expect(
      stageOf({
        status: "pending",
        packed: true,
        confirmationStatus: "confirmed",
      }),
    ).toBe("packed");
  });

  it("only auto-cancels pending parcels", () => {
    expect(canAutoCancelParcel("pending")).toBe(true);
    expect(canAutoCancelParcel("booked")).toBe(false);
    expect(canAutoCancelParcel("cancelled")).toBe(false);
  });

  it("cannot pack a cancelled order", () => {
    expect(canPackParcel("pending")).toBe(true);
    expect(canPackParcel("cancelled")).toBe(false);
    expect(canPackParcel("booked")).toBe(false);
  });
});
