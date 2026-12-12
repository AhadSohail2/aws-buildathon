import { beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.fn();
const runAdminTurn = vi.fn();
const runCustomerOrderTurn = vi.fn();
const sendTextMessage = vi.fn();
const sendImageMessage = vi.fn();

vi.mock("@crackastore/db", () => ({
  withTenant: vi.fn((_tenantId: string, fn: (tx: unknown) => unknown) =>
    fn({ message: { findUnique } }),
  ),
}));

vi.mock("@crackastore/gateway", () => ({
  sendTextMessage: (...args: unknown[]) => sendTextMessage(...args),
  sendImageMessage: (...args: unknown[]) => sendImageMessage(...args),
  getStoreInstance: vi.fn(),
}));

vi.mock("@crackastore/mcp", () => ({
  runAdminTurn: (...args: unknown[]) => runAdminTurn(...args),
  runCustomerOrderTurn: (...args: unknown[]) => runCustomerOrderTurn(...args),
}));

import { processWhatsAppAgentJob } from "../src/whatsapp-agent";

const job = {
  tenantId: "tenant-1",
  sessionId: "session-1",
  messageId: "msg-1",
};

describe("processWhatsAppAgentJob", () => {
  beforeEach(() => {
    findUnique.mockReset();
    runAdminTurn.mockReset();
    runCustomerOrderTurn.mockReset();
    sendTextMessage.mockReset();
    sendImageMessage.mockReset();
    runAdminTurn.mockResolvedValue({ status: "replied", text: "ok", pending: { kind: "none" } });
    runCustomerOrderTurn.mockResolvedValue({ status: "replied", text: "salam" });
  });

  it("skips when the message is missing", async () => {
    findUnique.mockResolvedValue(null);
    await processWhatsAppAgentJob(job);
    expect(runAdminTurn).not.toHaveBeenCalled();
    expect(runCustomerOrderTurn).not.toHaveBeenCalled();
  });

  it("skips outbound / fromMe messages", async () => {
    findUnique.mockResolvedValue({
      id: "msg-1",
      body: "hi",
      direction: "outbound",
      fromMe: true,
      messageType: "conversation",
      session: { id: "session-1", phone: "923001234567", participantRole: "admin" },
    });
    await processWhatsAppAgentJob(job);
    expect(runAdminTurn).not.toHaveBeenCalled();
    expect(runCustomerOrderTurn).not.toHaveBeenCalled();
  });

  it("runs the customer order turn for customer sessions", async () => {
    findUnique.mockResolvedValue({
      id: "msg-1",
      body: "White Lawn Suit",
      direction: "inbound",
      fromMe: false,
      messageType: "conversation",
      session: { id: "session-1", phone: "923001234567", participantRole: "customer" },
    });

    await processWhatsAppAgentJob(job);

    expect(runAdminTurn).not.toHaveBeenCalled();
    expect(runCustomerOrderTurn).toHaveBeenCalledOnce();
    const arg = runCustomerOrderTurn.mock.calls[0]![0] as {
      storeId: string;
      customerPhone: string;
      messageText: string;
      nonText?: boolean;
      replyToCustomer: (text: string) => Promise<void>;
    };
    expect(arg).toMatchObject({
      storeId: "tenant-1",
      customerPhone: "923001234567",
      messageText: "White Lawn Suit",
      nonText: false,
    });

    await arg.replyToCustomer("Assalam o Alaikum");
    expect(sendTextMessage).toHaveBeenCalledWith({
      tenantId: "tenant-1",
      to: "923001234567",
      text: "Assalam o Alaikum",
    });
  });

  it("marks customer media as nonText", async () => {
    findUnique.mockResolvedValue({
      id: "msg-1",
      body: null,
      direction: "inbound",
      fromMe: false,
      messageType: "imageMessage",
      session: { id: "session-1", phone: "923001234567", participantRole: "customer" },
    });

    await processWhatsAppAgentJob(job);

    expect(runCustomerOrderTurn).toHaveBeenCalledWith(
      expect.objectContaining({ messageText: "", nonText: true }),
    );
    expect(runAdminTurn).not.toHaveBeenCalled();
  });

  it("runs the admin turn and wires WhatsApp senders", async () => {
    findUnique.mockResolvedValue({
      id: "msg-1",
      body: "  kitne orders?  ",
      direction: "inbound",
      fromMe: false,
      messageType: "conversation",
      session: { id: "session-1", phone: "923001234567", participantRole: "admin" },
    });

    await processWhatsAppAgentJob(job);

    expect(runCustomerOrderTurn).not.toHaveBeenCalled();
    expect(runAdminTurn).toHaveBeenCalledOnce();
    const arg = runAdminTurn.mock.calls[0]![0] as {
      storeId: string;
      sessionId: string;
      inboundMessageId: string;
      actorPhone: string;
      messageText: string;
      replyToAdmin: (text: string) => Promise<void>;
      sendWhatsApp: (input: { to: string; text: string }) => Promise<void>;
      sendWhatsAppImage: (input: {
        to: string;
        imageUrl: string;
        caption?: string;
      }) => Promise<void>;
    };
    expect(arg).toMatchObject({
      storeId: "tenant-1",
      sessionId: "session-1",
      inboundMessageId: "msg-1",
      actorPhone: "923001234567",
      messageText: "kitne orders?",
    });

    await arg.replyToAdmin("jawab");
    expect(sendTextMessage).toHaveBeenCalledWith({
      tenantId: "tenant-1",
      to: "923001234567",
      text: "jawab",
    });

    await arg.sendWhatsApp({ to: "923009876543", text: "customer note" });
    expect(sendTextMessage).toHaveBeenCalledWith({
      tenantId: "tenant-1",
      to: "923009876543",
      text: "customer note",
    });

    await arg.sendWhatsAppImage({
      to: "923001234567",
      imageUrl: "https://cdn.example.com/post.jpg",
      caption: "Draft",
    });
    expect(sendImageMessage).toHaveBeenCalledWith({
      tenantId: "tenant-1",
      to: "923001234567",
      imageUrl: "https://cdn.example.com/post.jpg",
      caption: "Draft",
    });
  });

  it("does not send when runAdminTurn reports already_replied (idempotent retry)", async () => {
    findUnique.mockResolvedValue({
      id: "msg-1",
      body: "dashboard",
      direction: "inbound",
      fromMe: false,
      messageType: "conversation",
      session: { id: "session-1", phone: "923001234567", participantRole: "admin" },
    });
    runAdminTurn.mockResolvedValue({ status: "skipped", reason: "already_replied" });

    await processWhatsAppAgentJob(job);

    expect(runAdminTurn).toHaveBeenCalledOnce();
    expect(sendTextMessage).not.toHaveBeenCalled();
  });
});
