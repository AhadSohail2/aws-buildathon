import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StoreAgentContext } from "../src/context";

const getOrderByNumber = vi.fn();
const listOrders = vi.fn();
const checkStock = vi.fn();
const packOrder = vi.fn();
const bookParcelsForStore = vi.fn();
const createManualOrder = vi.fn();
const cancelOrder = vi.fn();
const upsertPendingAction = vi.fn();
const sendWhatsApp = vi.fn();

vi.mock("@crackastore/store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@crackastore/store")>();
  return {
    ...actual,
    getOrderByNumber: (...args: unknown[]) => getOrderByNumber(...args),
    listOrders: (...args: unknown[]) => listOrders(...args),
    checkStock: (...args: unknown[]) => checkStock(...args),
    packOrder: (...args: unknown[]) => packOrder(...args),
    bookParcelsForStore: (...args: unknown[]) => bookParcelsForStore(...args),
    createManualOrder: (...args: unknown[]) => createManualOrder(...args),
    cancelOrder: (...args: unknown[]) => cancelOrder(...args),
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

const {
  runConfirmAndPack,
  runBookParcels,
  runSendWhatsapp,
  runAddProduct,
  runCreateOrder,
  runCancelOrder,
  runUpdateOrderStatus,
  runArchiveProduct,
} = await import("../src/tools/writes");

const ctx: StoreAgentContext = {
  storeId: "store_1",
  sessionId: "session_1",
  actorPhone: "923001234567",
  sendWhatsApp,
};

function pendingOrder(overrides: Record<string, unknown> = {}) {
  return {
    number: 1042,
    status: "pending",
    packed: false,
    customer: {
      name: "Ali",
      phone: "+92 300 1234567",
      city: "Lahore",
      address: "House 1",
      history: { delivered: 0, returned: 0, refused: 0 },
    },
    cityMatch: "Lahore",
    lines: [
      {
        qty: 1,
        unitPrice: 240_000,
        name: "Shirt",
        variant: "",
        sku: "S1",
        productId: "p",
        art: { base: "", stripe: "" },
      },
    ],
    deliveryFee: 0,
    courier: null,
    weightKg: 0.5,
    cityInput: "Lahore",
    id: "o1",
    tenantId: "store_1",
    placedAt: new Date().toISOString(),
    events: [],
    labels: [],
    ...overrides,
  };
}

describe("write tools require confirmation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    upsertPendingAction.mockResolvedValue(undefined);
  });

  it("confirm_and_pack stores pending and does not pack", async () => {
    getOrderByNumber.mockResolvedValue(pendingOrder());

    const result = await runConfirmAndPack(ctx, { orderNumber: 1042 });

    expect(result).toMatchObject({ status: "confirmation_required" });
    expect(String((result as { summary: string }).summary)).toMatch(/YES/i);
    expect(upsertPendingAction).toHaveBeenCalledOnce();
    expect(packOrder).not.toHaveBeenCalled();
  });

  it("book_parcels stores pending and does not book", async () => {
    listOrders.mockResolvedValue([pendingOrder({ number: 10, packed: true })]);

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

  it("add_product stores pending and does not create", async () => {
    const result = await runAddProduct(ctx, { name: "Blue Kameez", price: 2500, stock: 5 });
    expect(result).toMatchObject({ status: "confirmation_required" });
    expect(upsertPendingAction).toHaveBeenCalledOnce();
    expect(String((result as { summary: string }).summary)).toMatch(/Blue Kameez/);
  });

  it("create_order asks for missing name/city/address without pending", async () => {
    const result = await runCreateOrder(ctx, {
      phone: "03001234567",
      items: [{ product: "Blue Kameez", qty: 2 }],
    });
    expect(result).toMatchObject({
      status: "missing_fields",
      missing: expect.arrayContaining(["name", "city", "address"]),
    });
    expect(upsertPendingAction).not.toHaveBeenCalled();
    expect(createManualOrder).not.toHaveBeenCalled();
  });

  it("create_order stores pending when required fields are present", async () => {
    const result = await runCreateOrder(ctx, {
      phone: "03001234567",
      name: "Sara",
      city: "Lahore",
      address: "Street 5, House 12",
      items: [{ product: "Blue Kameez", qty: 2 }],
    });
    expect(result).toMatchObject({ status: "confirmation_required" });
    expect(upsertPendingAction).toHaveBeenCalledOnce();
    expect(createManualOrder).not.toHaveBeenCalled();
  });

  it("cancel_order requires a reason and does not cancel yet", async () => {
    const missing = await runCancelOrder(ctx, { orderNumber: 1042 });
    expect(missing).toMatchObject({ status: "missing_fields", missing: ["reason"] });
    expect(upsertPendingAction).not.toHaveBeenCalled();

    getOrderByNumber.mockResolvedValue(pendingOrder());
    const result = await runCancelOrder(ctx, { orderNumber: 1042, reason: "Customer not answering" });
    expect(result).toMatchObject({ status: "confirmation_required" });
    expect(String((result as { summary: string }).summary)).toMatch(/YES to cancel/i);
    expect(cancelOrder).not.toHaveBeenCalled();
  });

  it("update_order_status rejects courier stages and cancel", async () => {
    getOrderByNumber.mockResolvedValue(pendingOrder());
    const delivered = await runUpdateOrderStatus(ctx, {
      orderNumber: 1042,
      to: "delivered" as "packed",
    });
    expect(delivered).toMatchObject({ ok: false });
    expect(String((delivered as { error: string }).error)).toMatch(/Courier stages|website/i);
    expect(upsertPendingAction).not.toHaveBeenCalled();

    const cancelled = await runUpdateOrderStatus(ctx, {
      orderNumber: 1042,
      to: "cancelled" as "packed",
    });
    expect(cancelled).toMatchObject({ ok: false });
    expect(String((cancelled as { error: string }).error)).toMatch(/cancel_order/i);
  });

  it("update_order_status to packed stores pending only", async () => {
    getOrderByNumber.mockResolvedValue(pendingOrder());
    const result = await runUpdateOrderStatus(ctx, { orderNumber: 1042, to: "packed" });
    expect(result).toMatchObject({ status: "confirmation_required" });
    expect(packOrder).not.toHaveBeenCalled();
  });

  it("archive_product skips confirmation when already draft", async () => {
    checkStock.mockResolvedValue([
      { id: "p1", name: "Shirt", sku: "SHIRT-1", stock: 3, lowStockAt: 2, status: "draft", state: "ok" },
    ]);
    const result = await runArchiveProduct(ctx, { sku: "SHIRT-1" });
    expect(result).toMatchObject({ ok: true, alreadyHidden: true });
    expect(upsertPendingAction).not.toHaveBeenCalled();
  });
});
