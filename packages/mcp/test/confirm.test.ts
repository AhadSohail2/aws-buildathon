import { describe, expect, it } from "vitest";
import { classifyConfirmation } from "../src/confirm";

describe("classifyConfirmation", () => {
  it("accepts allowlisted YES phrases", () => {
    for (const msg of [
      "yes",
      "YES",
      "Yes!",
      "haan",
      "han.",
      "ji",
      "jee",
      "confirm",
      "approve",
    ]) {
      expect(classifyConfirmation(msg), msg).toBe("confirm");
    }
  });

  it("accepts cancel phrases", () => {
    for (const msg of ["no", "nahi", "nahin", "cancel", "Cancel!"]) {
      expect(classifyConfirmation(msg), msg).toBe("cancel");
    }
  });

  it("does not treat bare ok or longer sentences as confirm", () => {
    expect(classifyConfirmation("ok")).toBe("other");
    expect(classifyConfirmation("yes please pack it")).toBe("other");
    expect(classifyConfirmation("haan bilkul")).toBe("other");
    expect(classifyConfirmation("")).toBe("other");
  });
});
