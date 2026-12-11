import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StoreAgentContext } from "../src/context";

const getOrderByNumber = vi.fn();
const listOrders = vi.fn();
const packOrder = vi.fn();
const bookParcelsForStore = vi.fn();
const upsertPendingAction = vi.fn();
const sendWhatsApp = vi.fn();

vi.mock("@crackastore/store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@crackastore/store")>();
  return {
    ...actual,
    getOrderByNumber: (...args: unknown[]) => getOrderByNumber(...args),
    listOrders: (...args: unknown[]) => listOrders(...args),
    packOrder: (...args: unknown[]) => packOrder(...args),
    bookParcelsForStore: (...args: unknown[]) => bookParcelsForStore(...args),
  };
});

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

const { runConfirmAndPack, runBookParcels, runSendWhatsapp, runAddProduct } = await import("../src/tools/writes");

const ctx: StoreAgentContext = {
  storeId: "store_1",
  sessionId: "session_1",
  actorPhone: "923001234567",
  sendWhatsApp,
};

describe("write tools require confirmation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    upsertPendingAction.mockResolvedValue(undefined);
  });

  it("confirm_and_pack stores pending and does not pack", async () => {
    getOrderByNumber.mockResolvedValue({
      number: 1042,
      status: "pending",
      packed: false,
      customer: { name: "Ali", phone: "92300", city: "Lahore", address: "x", history: { delivered: 0, returned: 0, refused: 0 } },
      cityMatch: "Lahore",
      lines: [{ qty: 1, unitPrice: 240_000, name: "Shirt", variant: "", sku: "S1", productId: "p", art: { base: "", stripe: "" } }],
      deliveryFee: 0,
      courier: null,
      weightKg: 0.5,
      cityInput: "Lahore",
      id: "o1",
      tenantId: "store_1",
      placedAt: new Date().toISOString(),
      events: [],
      labels: [],
    });

    const result = await runConfirmAndPack(ctx, { orderNumber: 1042 });

    expect(result).toMatchObject({ status: "confirmation_required" });
    expect(String((result as { summary: string }).summary)).toMatch(/YES/i);
    expect(upsertPendingAction).toHaveBeenCalledOnce();
    expect(packOrder).not.toHaveBeenCalled();
  });

  it("book_parcels stores pending and does not book", async () => {
    listOrders.mockResolvedValue([
      {
        number: 10,
        status: "pending",
        packed: true,
        customer: { name: "Sara", phone: "92300", city: "Karachi", address: "x", history: { delivered: 0, returned: 0, refused: 0 } },
        cityMatch: "Karachi",
        lines: [{ qty: 1, unitPrice: 100_00, name: "Item", variant: "", sku: "I1", productId: "p", art: { base: "", stripe: "" } }],
        deliveryFee: 0,
        courier: null,
        weightKg: 0.5,
        cityInput: "Karachi",
        id: "o2",
        tenantId: "store_1",
        placedAt: new Date().toISOString(),
        events: [],
        labels: [],
      },
    ]);

    const result = await runBookParcels(ctx, { orderNumbers: [10, 99] });

    expect(result).toMatchObject({ status: "confirmation_required", eligible: [10], notReady: [99] });
    expect(upsertPendingAction).toHaveBeenCalledOnce();
    expect(bookParcelsForStore).not.toHaveBeenCalled();
  });

  it("send_whatsapp stores pending and does not send", async () => {
    const result = await runSendWhatsapp(ctx, { to: "923009998887", text: "Salam, order ready" });

    expect(result).toMatchObject({ status: "confirmation_required" });
    expect(upsertPendingAction).toHaveBeenCalledOnce();
    expect(sendWhatsApp).not.toHaveBeenCalled();
  });

  it("add_product stores pending and does not choose a SKU", async () => {
    const result = await runAddProduct(ctx, {
      name: "Cotton kurta",
      price: 2490,
      stock: 12,
      description: "Soft cotton, unstitched",
    });

    expect(result).toMatchObject({ status: "confirmation_required" });
    expect(String((result as { summary: string }).summary)).toMatch(/YES/i);
    expect(String((result as { summary: string }).summary)).toMatch(/SKU/i);
    const pending = upsertPendingAction.mock.calls[0]![1] as {
      toolName: string;
      arguments: Record<string, unknown>;
    };
    expect(pending.toolName).toBe("add_product");
    expect(pending.arguments).toMatchObject({ name: "Cotton kurta", price: 2490, stock: 12 });
    expect(pending.arguments).not.toHaveProperty("sku");
  });
});
