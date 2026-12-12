import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StoreAgentContext } from "../src/context";

const upsertPendingAction = vi.fn();
const fetchInstagramConnection = vi.fn();
const createInstagramProductDraft = vi.fn();
const createInstagramTopicDraft = vi.fn();
const resolveStoreOwnerUserId = vi.fn();
const resolveStoreProductForPost = vi.fn();

vi.mock("../src/audit", () => ({
  auditedToolCall: async (
    _ctx: unknown,
    _name: string,
    _args: unknown,
    fn: () => Promise<unknown>,
  ) => fn(),
  recordToolCall: vi.fn(),
}));

vi.mock("../src/confirm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/confirm")>();
  return {
    ...actual,
    upsertPendingAction: (...args: unknown[]) => upsertPendingAction(...args),
  };
});

vi.mock("../src/social/client", () => ({
  fetchInstagramConnection: (...args: unknown[]) => fetchInstagramConnection(...args),
  createInstagramProductDraft: (...args: unknown[]) => createInstagramProductDraft(...args),
  createInstagramTopicDraft: (...args: unknown[]) => createInstagramTopicDraft(...args),
}));

vi.mock("../src/social/owner", () => ({
  resolveStoreOwnerUserId: (...args: unknown[]) => resolveStoreOwnerUserId(...args),
}));

vi.mock("../src/social/products", () => ({
  resolveStoreProductForPost: (...args: unknown[]) => resolveStoreProductForPost(...args),
}));

const { runCheckInstagramConnection, runGenerateInstagramPost } = await import(
  "../src/tools/instagram"
);

const ctx: StoreAgentContext = {
  storeId: "store_1",
  sessionId: "session_1",
  actorPhone: "923001234567",
  sendWhatsApp: vi.fn(),
};

describe("Instagram admin tools", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resolveStoreOwnerUserId.mockResolvedValue("user_owner");
    upsertPendingAction.mockResolvedValue(undefined);
  });

  it("check_instagram_connection reports not linked", async () => {
    fetchInstagramConnection.mockResolvedValue({
      ok: true,
      status: 200,
      data: { connected: false, reason: "not_linked" },
    });
    const result = await runCheckInstagramConnection(ctx);
    expect(result).toMatchObject({
      ok: false,
      connected: false,
      error: expect.stringContaining("not linked"),
    });
  });

  it("generate_instagram_post arms publish pending without uploading", async () => {
    fetchInstagramConnection.mockResolvedValue({
      ok: true,
      status: 200,
      data: { connected: true, accountId: "acc_1", username: "shop" },
    });
    resolveStoreProductForPost.mockResolvedValue({
      status: "found",
      product: {
        id: "prod_1",
        name: "Blue Kameez",
        price: 4500,
        currency: "PKR",
        imageUrl: "http://localhost:3000/media/t/hash-800.webp",
      },
    });
    createInstagramProductDraft.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ok: true,
        postId: "post_1",
        imageUrl: "https://cdn.example.com/post.jpg",
        caption: "Blue kameez ready",
        hashtags: ["fashion"],
        title: "Blue Kameez",
      },
    });

    const result = await runGenerateInstagramPost(ctx, { productName: "Blue Kameez" });

    expect(result).toMatchObject({
      status: "confirmation_required",
      postId: "post_1",
      imageUrl: "https://cdn.example.com/post.jpg",
    });
    expect(createInstagramProductDraft).toHaveBeenCalled();
    expect(createInstagramTopicDraft).not.toHaveBeenCalled();
    expect(upsertPendingAction).toHaveBeenCalledWith(
      ctx,
      expect.objectContaining({
        toolName: "publish_instagram_post",
        arguments: { postId: "post_1", userId: "user_owner" },
      }),
    );
  });

  it("generate_instagram_post stops when Instagram is not linked", async () => {
    fetchInstagramConnection.mockResolvedValue({
      ok: true,
      status: 200,
      data: { connected: false, reason: "disconnected" },
    });
    const result = await runGenerateInstagramPost(ctx, { productName: "Blue Kameez" });
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("not linked") });
    expect(createInstagramProductDraft).not.toHaveBeenCalled();
    expect(upsertPendingAction).not.toHaveBeenCalled();
  });
});
