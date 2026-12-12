import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StoreAgentContext } from "../src/context";

const findUniquePending = vi.fn();
const deleteManyPending = vi.fn();
const packOrder = vi.fn();
const bookParcelsForStore = vi.fn();
const createProduct = vi.fn();
const cancelOrder = vi.fn();
const createManualOrder = vi.fn();
const unpackOrder = vi.fn();
const sendWhatsApp = vi.fn();

vi.mock("@crackastore/db", () => ({
  withTenant: async (_id: string, fn: (tx: unknown) => Promise<unknown>) =>
    fn({
      agentPendingAction: {
        findUnique: findUniquePending,
        deleteMany: deleteManyPending,
        upsert: vi.fn(),
      },
      agentToolCall: { create: vi.fn().mockResolvedValue({}) },
    }),
}));

vi.mock("@crackastore/store", () => ({
  packOrder: (...args: unknown[]) => packOrder(...args),
  bookParcelsForStore: (...args: unknown[]) => bookParcelsForStore(...args),
  createProduct: (...args: unknown[]) => createProduct(...args),
  cancelOrder: (...args: unknown[]) => cancelOrder(...args),
  createManualOrder: (...args: unknown[]) => createManualOrder(...args),
  unpackOrder: (...args: unknown[]) => unpackOrder(...args),
}));

const publishInstagramPost = vi.fn();
const rejectInstagramPost = vi.fn();

vi.mock("../src/social/client", () => ({
  publishInstagramPost: (...args: unknown[]) => publishInstagramPost(...args),
  rejectInstagramPost: (...args: unknown[]) => rejectInstagramPost(...args),
}));

vi.mock("../src/social/owner", () => ({
  resolveStoreOwnerUserId: vi.fn(async () => "user_owner"),
}));

const { handlePendingOnInbound } = await import("../src/confirm");

const ctx: StoreAgentContext = {
  storeId: "store_1",
  sessionId: "session_1",
  actorPhone: "923001234567",
  sendWhatsApp,
};

function pending(overrides: Record<string, unknown> = {}) {
  return {
    sessionId: "session_1",
    toolName: "confirm_and_pack",
    arguments: { orderNumber: 1042 },
    summary: "Pack order #1042",
    expiresAt: new Date(Date.now() + 60_000),
    ...overrides,
  };
}

describe("handlePendingOnInbound", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    deleteManyPending.mockResolvedValue({ count: 1 });
    packOrder.mockResolvedValue({ packed: true, autoBook: false });
    bookParcelsForStore.mockResolvedValue({ booked: [10], failed: [] });
    cancelOrder.mockResolvedValue({ ok: true });
    createManualOrder.mockResolvedValue({ ok: true, order: { number: 1100 } });
    unpackOrder.mockResolvedValue({ ok: true });
    sendWhatsApp.mockResolvedValue(undefined);
    createProduct.mockResolvedValue({
      ok: true,
      name: "Cotton kurta",
      sku: "P-0003",
      price: 2490,
      stock: 12,
    });
  });

  it("returns none when nothing is pending", async () => {
    findUniquePending.mockResolvedValue(null);
    await expect(handlePendingOnInbound(ctx, "yes")).resolves.toEqual({ status: "none" });
    expect(packOrder).not.toHaveBeenCalled();
  });

  it("clears pending on a non-YES message without executing", async () => {
    findUniquePending.mockResolvedValue(pending());
    const result = await handlePendingOnInbound(ctx, "kitne orders?");
    expect(result).toEqual({ status: "none" });
    expect(deleteManyPending).toHaveBeenCalled();
    expect(packOrder).not.toHaveBeenCalled();
  });

  it("cancels on nahi without executing", async () => {
    findUniquePending.mockResolvedValue(pending());
    const result = await handlePendingOnInbound(ctx, "nahi");
    expect(result).toEqual({ status: "cancelled", summary: "Pack order #1042" });
    expect(deleteManyPending).toHaveBeenCalled();
    expect(packOrder).not.toHaveBeenCalled();
  });

  it("commits confirm_and_pack only on allowlisted YES", async () => {
    findUniquePending.mockResolvedValue(pending());
    const result = await handlePendingOnInbound(ctx, "YES");
    expect(result).toMatchObject({
      status: "committed",
      toolName: "confirm_and_pack",
    });
    expect(packOrder).toHaveBeenCalledWith("store_1", 1042);
    expect(deleteManyPending).toHaveBeenCalled();
  });

  it("rejects expired YES without executing", async () => {
    findUniquePending.mockResolvedValue(
      pending({ expiresAt: new Date(Date.now() - 1_000) }),
    );
    const result = await handlePendingOnInbound(ctx, "haan");
    expect(result).toEqual({ status: "expired", summary: "Pack order #1042" });
    expect(packOrder).not.toHaveBeenCalled();
    expect(deleteManyPending).toHaveBeenCalled();
  });

  it("commits send_whatsapp on YES via injected sender", async () => {
    findUniquePending.mockResolvedValue(
      pending({
        toolName: "send_whatsapp",
        arguments: { to: "923009998887", text: "Salam" },
        summary: "Send WhatsApp to customer",
      }),
    );
    const result = await handlePendingOnInbound(ctx, "confirm");
    expect(result).toMatchObject({ status: "committed", toolName: "send_whatsapp" });
    expect(sendWhatsApp).toHaveBeenCalledWith({ to: "923009998887", text: "Salam" });
    expect(packOrder).not.toHaveBeenCalled();
  });

  it("creates the product only after YES", async () => {
    findUniquePending.mockResolvedValue(
      pending({
        toolName: "add_product",
        arguments: { name: "Cotton kurta", price: 2490, stock: 12, description: "Soft cotton" },
        summary: "Add Cotton kurta",
      }),
    );

    const result = await handlePendingOnInbound(ctx, "YES");

    expect(result).toMatchObject({ status: "committed", toolName: "add_product" });
    expect(createProduct).toHaveBeenCalledWith("store_1", {
      name: "Cotton kurta",
      priceRupees: 2490,
      stock: 12,
      description: "Soft cotton",
    });
  });

  it("does not create a product when the admin has not confirmed", async () => {
    findUniquePending.mockResolvedValue(
      pending({
        toolName: "add_product",
        arguments: { name: "Cotton kurta", price: 2490, stock: 12 },
        summary: "Add Cotton kurta",
      }),
    );

    const result = await handlePendingOnInbound(ctx, "add another one");

    expect(result).toEqual({ status: "none" });
    expect(createProduct).not.toHaveBeenCalled();
  });

  it("commits cancel_order on YES", async () => {
    findUniquePending.mockResolvedValue(
      pending({
        toolName: "cancel_order",
        arguments: { orderNumber: 1042, reason: "Fake order" },
        summary: "Cancel order #1042",
      }),
    );
    const result = await handlePendingOnInbound(ctx, "yes");
    expect(result).toMatchObject({ status: "committed", toolName: "cancel_order" });
    expect(cancelOrder).toHaveBeenCalledWith("store_1", 1042, "Fake order");
  });

  it("commits create_order on YES", async () => {
    findUniquePending.mockResolvedValue(
      pending({
        toolName: "create_order",
        arguments: {
          phone: "03001234567",
          name: "Sara",
          city: "Lahore",
          address: "Street 5",
          source: "whatsapp",
          items: [{ product: "Blue Kameez", qty: 2 }],
        },
        summary: "Create order",
      }),
    );
    const result = await handlePendingOnInbound(ctx, "haan");
    expect(result).toMatchObject({ status: "committed", toolName: "create_order" });
    expect(createManualOrder).toHaveBeenCalled();
  });

  it("commits update_order_status unpack on YES", async () => {
    findUniquePending.mockResolvedValue(
      pending({
        toolName: "update_order_status",
        arguments: { orderNumber: 1042, to: "to_confirm" },
        summary: "Unpack order",
      }),
    );
    const result = await handlePendingOnInbound(ctx, "ji");
    expect(result).toMatchObject({ status: "committed", toolName: "update_order_status" });
    expect(unpackOrder).toHaveBeenCalledWith("store_1", 1042);
  });

  it("publishes Instagram on approve", async () => {
    publishInstagramPost.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, platformPostId: "ig_1", post: { postId: "post_1", status: "UPLOADED" } },
    });
    findUniquePending.mockResolvedValue(
      pending({
        toolName: "publish_instagram_post",
        arguments: { postId: "post_1", userId: "user_owner" },
        summary: "Publish Instagram post",
      }),
    );
    const result = await handlePendingOnInbound(ctx, "approve");
    expect(result).toMatchObject({ status: "committed", toolName: "publish_instagram_post" });
    expect(publishInstagramPost).toHaveBeenCalledWith("user_owner", "post_1");
    expect(rejectInstagramPost).not.toHaveBeenCalled();
  });

  it("rejects Instagram draft on nahi without publishing", async () => {
    rejectInstagramPost.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true },
    });
    findUniquePending.mockResolvedValue(
      pending({
        toolName: "publish_instagram_post",
        arguments: { postId: "post_1", userId: "user_owner" },
        summary: "Publish Instagram post",
      }),
    );
    const result = await handlePendingOnInbound(ctx, "nahi");
    expect(result).toEqual({ status: "cancelled", summary: "Publish Instagram post" });
    expect(rejectInstagramPost).toHaveBeenCalledWith("user_owner", "post_1");
    expect(publishInstagramPost).not.toHaveBeenCalled();
  });
});
