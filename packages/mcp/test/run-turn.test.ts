import { beforeEach, describe, expect, it, vi } from "vitest";

const findUniqueTurn = vi.fn();
const upsertTurn = vi.fn();
const findUniqueInstance = vi.fn();
const findUniqueTenant = vi.fn();
const replyToAdmin = vi.fn();

vi.mock("@crackastore/db", () => ({
  AgentTurnStatus: {
    running: "running",
    replied: "replied",
    failed: "failed",
    skipped: "skipped",
  },
  MessageDirection: { inbound: "inbound", outbound: "outbound" },
  withTenant: async (_id: string, fn: (tx: unknown) => Promise<unknown>) =>
    fn({
      agentTurn: {
        findUnique: findUniqueTurn,
        upsert: upsertTurn,
      },
      whatsAppInstance: { findUnique: findUniqueInstance },
      tenant: { findUnique: findUniqueTenant },
      message: { findMany: vi.fn().mockResolvedValue([]) },
    }),
}));

vi.mock("../src/confirm", () => ({
  handlePendingOnInbound: vi.fn().mockResolvedValue({ status: "none" }),
}));

vi.mock("../src/server", () => ({
  createAdminMcpServer: vi.fn(() => ({
    connect: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  })),
}));

vi.mock("@modelcontextprotocol/sdk/inMemory.js", () => ({
  InMemoryTransport: {
    createLinkedPair: () => [{}, {}],
  },
}));

vi.mock("@ai-sdk/mcp", () => ({
  createMCPClient: vi.fn(async () => ({
    tools: async () => ({}),
    close: async () => undefined,
  })),
}));

vi.mock("../src/model", () => ({
  createAdminModel: vi.fn(() => "mock-model"),
}));

vi.mock("ai", () => ({
  generateText: vi.fn(async () => ({ text: "Aaj 3 orders hain." })),
  stepCountIs: vi.fn(() => () => false),
}));

const { runAdminTurn } = await import("../src/run-turn");

describe("runAdminTurn", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findUniqueTurn.mockResolvedValue(null);
    upsertTurn.mockResolvedValue({});
    findUniqueInstance.mockResolvedValue({ adminPhone: "923001234567" });
    findUniqueTenant.mockResolvedValue({ name: "Demo Store" });
    replyToAdmin.mockResolvedValue(undefined);
  });

  it("skips when already replied", async () => {
    findUniqueTurn.mockResolvedValue({ status: "replied" });
    const result = await runAdminTurn({
      storeId: "t1",
      sessionId: "s1",
      inboundMessageId: "m1",
      actorPhone: "923001234567",
      messageText: "dashboard",
      replyToAdmin,
    });
    expect(result).toEqual({ status: "skipped", reason: "already_replied" });
    expect(replyToAdmin).not.toHaveBeenCalled();
  });

  it("skips when sender is not admin", async () => {
    findUniqueInstance.mockResolvedValue({ adminPhone: "923009999999" });
    const result = await runAdminTurn({
      storeId: "t1",
      sessionId: "s1",
      inboundMessageId: "m1",
      actorPhone: "923001234567",
      messageText: "dashboard",
      replyToAdmin,
    });
    expect(result).toEqual({ status: "skipped", reason: "not_admin" });
    expect(replyToAdmin).not.toHaveBeenCalled();
  });

  it("replies with model text for an admin", async () => {
    const result = await runAdminTurn({
      storeId: "t1",
      sessionId: "s1",
      inboundMessageId: "m1",
      actorPhone: "923001234567",
      messageText: "aaj kitne orders?",
      replyToAdmin,
    });
    expect(result).toMatchObject({ status: "replied", text: "Aaj 3 orders hain." });
    expect(replyToAdmin).toHaveBeenCalledWith("Aaj 3 orders hain.");
  });
});
