import { describe, expect, it } from "vitest";
import { matchConfirmationPhrase } from "../src/order-confirmation/phrases";

describe("matchConfirmationPhrase", () => {
  it("matches confirm phrases in English, Roman Urdu, and Urdu", () => {
    for (const msg of ["yes", "YES!", "haan", "ji", "bilkul", "theek hai", "ہاں", "جی ہاں"]) {
      expect(matchConfirmationPhrase(msg), msg).toBe("confirm");
    }
  });

  it("matches cancel phrases", () => {
    for (const msg of ["no", "cancel", "nahi", "nahin", "cancel karo", "نہیں", "منسوخ"]) {
      expect(matchConfirmationPhrase(msg), msg).toBe("cancel");
    }
  });

  it("does not treat bare ok or longer sentences as a phrase match", () => {
    expect(matchConfirmationPhrase("ok")).toBeNull();
    expect(matchConfirmationPhrase("yes please change address")).toBeNull();
    expect(matchConfirmationPhrase("haan mera address galat hai")).toBeNull();
    expect(matchConfirmationPhrase("")).toBeNull();
  });

  it("does not treat bare ok as confirm even with punctuation", () => {
    expect(matchConfirmationPhrase("ok.")).toBeNull();
    expect(matchConfirmationPhrase("OK!")).toBeNull();
  });
});
