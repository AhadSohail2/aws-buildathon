import { beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.fn();
const findMany = vi.fn();
const emailsSend = vi.fn();

vi.mock("@crackastore/db", () => ({
  prisma: () => ({
    tenant: { findUnique },
    membership: { findMany },
  }),
}));

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: (...args: unknown[]) => emailsSend(...args) };
  },
}));

const { notifyNewOrderOwners } = await import("../src/orders/notify");

describe("notifyNewOrderOwners", () => {
  beforeEach(() => {
    findUnique.mockReset();
    findMany.mockReset();
    emailsSend.mockReset();
    delete process.env.RESEND_API_KEY;
  });

  it("does nothing when the store opted out", async () => {
    findUnique.mockResolvedValue({ notifyNewOrder: false });
    await notifyNewOrderOwners({
      tenantId: "t1",
      storeName: "Noor",
      orderNumber: 10,
      totalPaisa: 100_000,
      customerName: "Ali",
      city: "Lahore",
    });
    expect(findMany).not.toHaveBeenCalled();
    expect(emailsSend).not.toHaveBeenCalled();
  });

  it("emails each owner when opted in and Resend is configured", async () => {
    process.env.RESEND_API_KEY = "re_test";
    findUnique.mockResolvedValue({ notifyNewOrder: true });
    findMany.mockResolvedValue([
      { user: { email: "a@example.com" } },
      { user: { email: "b@example.com" } },
    ]);
    emailsSend.mockResolvedValue({ data: { id: "1" }, error: null });

    await notifyNewOrderOwners({
      tenantId: "t1",
      storeName: "Noor Textiles",
      orderNumber: 42,
      totalPaisa: 705_000,
      customerName: "Ali",
      city: "Lahore",
    });

    expect(emailsSend).toHaveBeenCalledTimes(2);
    expect(emailsSend.mock.calls[0]![0]).toMatchObject({
      to: "a@example.com",
      subject: expect.stringContaining("#42"),
    });
    expect(String(emailsSend.mock.calls[0]![0].text)).toContain("Ali");
    expect(String(emailsSend.mock.calls[0]![0].text)).toContain("Lahore");
  });
});
