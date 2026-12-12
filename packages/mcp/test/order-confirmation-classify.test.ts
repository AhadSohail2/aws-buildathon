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

  it("matches cancel phrases without calling the model", async () => {
    const result = await classifyCustomerReply({ message: "cancel", order });
    expect(result).toMatchObject({ intent: "cancel", source: "phrase", language: "en" });
    expect(generateObject).not.toHaveBeenCalled();
  });

  it("classifies factual questions from the model", async () => {
    generateObject.mockResolvedValue({
      object: {
        intent: "question",
        newAddress: null,
        questionTopic: "total",
        reason: null,
      },
    });
    const result = await classifyCustomerReply({
      message: "what is the total amount for this order?",
      order,
    });
    expect(result).toMatchObject({
      intent: "question",
      source: "model",
      questionTopic: "total",
      language: "en",
    });
  });

  it("escalates complex questions the model marks as other", async () => {
    generateObject.mockResolvedValue({
      object: {
        intent: "question",
        newAddress: null,
        questionTopic: "other",
        reason: "Needs a person",
      },
    });
    const result = await classifyCustomerReply({
      message: "can you swap size and also change the fee?",
      order,
    });
    expect(result.intent).toBe("escalate");
    expect(result.source).toBe("model");
  });

  it("does not confirm a longer yes sentence; it asks for YES", async () => {
    generateObject.mockResolvedValue({
      object: {
        intent: "confirm",
        newAddress: null,
        questionTopic: null,
        reason: null,
      },
    });
    const result = await classifyCustomerReply({
      message: "yes please go ahead with this order",
      order,
    });
    expect(result).toMatchObject({
      intent: "question",
      questionTopic: "hold",
      source: "model",
    });
  });

  it("answers thanks and delivery timing without calling the model", async () => {
    const thanks = await classifyCustomerReply({ message: "thanks", order });
    const timing = await classifyCustomerReply({ message: "when will it come?", order });
    expect(thanks).toMatchObject({ intent: "question", questionTopic: "hold", source: "phrase" });
    expect(timing).toMatchObject({ intent: "question", questionTopic: "hold", source: "phrase" });
    expect(generateObject).not.toHaveBeenCalled();
  });

  it("does not cancel a long cancel sentence", async () => {
    generateObject.mockResolvedValue({
      object: {
        intent: "cancel",
        newAddress: null,
        questionTopic: null,
        reason: null,
      },
    });
    const result = await classifyCustomerReply({
      message: "please cancel this order for me",
      order,
    });
    expect(result).toMatchObject({
      intent: "question",
      questionTopic: "cancel_hint",
      source: "model",
    });
  });
});
