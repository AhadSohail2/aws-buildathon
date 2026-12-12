import { describe, expect, it } from "vitest";
import { decideInboundAgentEnqueue } from "../src/lib/whatsapp/inbound-agent";

describe("decideInboundAgentEnqueue", () => {
  it("enqueues admin plain text", () => {
    expect(
      decideInboundAgentEnqueue({
        fromMe: false,
        participantRole: "admin",
        messageType: "conversation",
        hasBody: true,
      }),
    ).toEqual({ enqueue: true, role: "admin" });
  });

  it("enqueues customer plain text", () => {
    expect(
      decideInboundAgentEnqueue({
        fromMe: false,
        participantRole: "customer",
        messageType: "extendedTextMessage",
        hasBody: true,
      }),
    ).toEqual({ enqueue: true, role: "customer" });
  });

  it("enqueues customer media without a body", () => {
    expect(
      decideInboundAgentEnqueue({
        fromMe: false,
        participantRole: "customer",
        messageType: "imageMessage",
        hasBody: false,
      }),
    ).toEqual({ enqueue: true, role: "customer" });
  });

  it("does not enqueue admin media", () => {
    expect(
      decideInboundAgentEnqueue({
        fromMe: false,
        participantRole: "admin",
        messageType: "imageMessage",
        hasBody: false,
      }),
    ).toEqual({ enqueue: false, reason: "unsupported_type" });
  });

  it("skips outbound messages", () => {
    expect(
      decideInboundAgentEnqueue({
        fromMe: true,
        participantRole: "customer",
        messageType: "conversation",
        hasBody: true,
      }),
    ).toEqual({ enqueue: false, reason: "outbound" });
  });

  it("skips empty plain-text bodies", () => {
    expect(
      decideInboundAgentEnqueue({
        fromMe: false,
        participantRole: "customer",
        messageType: "text",
        hasBody: false,
      }),
    ).toEqual({ enqueue: false, reason: "no_body" });
  });
});
