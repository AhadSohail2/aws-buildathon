import { beforeEach, describe, expect, it, vi } from "vitest";

const generateObject = vi.fn();

vi.mock("ai", async () => {
  const actual = await vi.importActual<typeof import("ai")>("ai");
  return { ...actual, generateObject: (...args: unknown[]) => generateObject(...args) };
});

vi.mock("../src/model", () => ({
  createAdminModel: () => ("mock-model" as unknown),
}));

import { classifyCustomerReply } from "../src/order-confirmation/classify";

const order = {
  orderNumber: 1001,
  customerName: "Hira",
  city: "Lahore",
  address: "House 12, Street 4",
  lines: [{ name: "Lawn Suit", variant: "Default", qty: 1 }],
  totalLabel: "Rs 2,500",
};

describe("classifyCustomerReply", () => {
  beforeEach(() => {
    generateObject.mockReset();
  });

  it("uses phrase matching before the model", async () => {
    const result = await classifyCustomerReply({ message: "haan", order });
    expect(result).toMatchObject({ intent: "confirm", source: "phrase", language: "roman_ur" });
    expect(generateObject).not.toHaveBeenCalled();
  });

  it("uses the model for longer replies", async () => {
    generateObject.mockResolvedValue({
      object: {
        intent: "change_address",
        newAddress: "Flat 5, Gulberg III near Liberty",
        questionTopic: null,
        reason: null,
      },
    });
    const result = await classifyCustomerReply({
      message: "Please deliver to Flat 5, Gulberg III near Liberty",
      order,
    });
    expect(result).toMatchObject({
      intent: "change_address",
      source: "model",
      address: "Flat 5, Gulberg III near Liberty",
      language: "en",
    });
  });

  it("escalates when the model fails", async () => {
    generateObject.mockRejectedValue(new Error("timeout"));
    const result = await classifyCustomerReply({
      message: "can you remove one item and add another?",
      order,
    });
    expect(result.intent).toBe("escalate");
    expect(result.source).toBe("fallback");
    expect(result.reason).toMatch(/timeout/);
  });

  it("escalates address intent without a usable address", async () => {
    generateObject.mockResolvedValue({
      object: {
        intent: "change_address",
        newAddress: "x",
        questionTopic: null,
        reason: null,
      },
    });
    const result = await classifyCustomerReply({
      message: "change my address please",
      order,
    });
    expect(result.intent).toBe("escalate");
    expect(result.source).toBe("model");
  });
});
