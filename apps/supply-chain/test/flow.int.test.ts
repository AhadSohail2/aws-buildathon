/**
 * End-to-end through the service layer against a real Postgres with RLS.
 * Runs only against a local database, never the shared one:
 *   SUPPLY_INTEGRATION=1 DATABASE_URL=postgresql://crackastore_app:…@localhost:5433/supply_test pnpm test
 */
import { prisma, withTenant } from "@crackastore/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decideApproval } from "../lib/supply/approvals";
import type { SupplyCtx } from "../lib/supply/context";
import { seedDemo } from "../lib/supply/demo";
import { processInbound, receiveInbound } from "../lib/supply/inbound";
import { handleStockLow } from "../lib/supply/lowStock";
import { requestOrderApproval, updateOrderStatus } from "../lib/supply/purchaseOrders";
import { compareQuotes, expireDue, getRfq } from "../lib/supply/rfq";

const url = process.env.DATABASE_URL ?? "";
const enabled = process.env.SUPPLY_INTEGRATION === "1" && /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(url);
process.env.SUPPLY_WHATSAPP_MODE = "simulate";

const rs = (n: number) => n * 100;

describe.skipIf(!enabled)("supply flow (local database)", () => {
  let merchantId = "";
  let otherMerchantId = "";
  let owner: SupplyCtx;
  let agent: SupplyCtx;
  let gateway: SupplyCtx;
  let suppliers: { key: string; id: string; phone: string }[] = [];
  let productId = "";
  let rfqId = "";
  let n = 0;

  const outbound = (flow?: string) =>
    withTenant(merchantId, (tx) => tx.supplyOutboundMessage.findMany({ where: flow ? { flow } : {}, orderBy: { createdAt: "asc" } }));

  async function reply(key: string, text: string, context?: Record<string, string>, messageId = `msg-${++n}`) {
    const s = suppliers.find((x) => x.key === key)!;
    const r = await receiveInbound({ merchantId, from: s.phone.replace("+", ""), text, messageId, context });
    return { ...r, outcome: r.id ? await processInbound(merchantId, r.id) : "duplicate" };
  }

  beforeAll(async () => {
    const tenants = await prisma().tenant.findMany({ orderBy: { createdAt: "asc" }, take: 2, select: { id: true } });
    merchantId = tenants[1].id;
    otherMerchantId = tenants[0].id;
    // Start clean for this merchant.
    await withTenant(merchantId, async (tx) => {
      for (const t of [
        "supply_events", "supply_approvals", "purchase_orders", "quotes", "rfq_suppliers", "rfqs",
        "supplier_products", "suppliers", "supply_products", "supply_inbound_messages", "supply_outbound_messages", "supply_settings",
      ]) {
        await tx.$executeRawUnsafe(`DELETE FROM ${t}`);
      }
    });
    owner = { merchantId, source: "dashboard", actor: "owner", role: "owner", actorName: "owner@test" };
    agent = { merchantId, source: "mcp", actor: "agent", actorName: "test agent" };
    gateway = { merchantId, source: "gateway", actor: "owner", actorName: "WhatsApp" };
    const seeded = await seedDemo(owner);
    suppliers = seeded.suppliers;
    productId = seeded.product.id;
  });

  afterAll(async () => {
    await prisma().$disconnect();
  });

  it("low stock creates a draft RFQ and sends nothing", async () => {
    const r = await handleStockLow({ ...owner, source: "store", actor: "system" }, { productId, currentStock: 3, threshold: 10 });
    expect(r.created).toBe(true);
    rfqId = r.rfqId as string;
    const { rfq, approvals } = await getRfq(owner, rfqId);
    expect(rfq.status).toBe("awaiting_approval");
    expect(rfq.quantity).toBe(200);
    expect(rfq.maxPrice).toBe(rs(800));
    expect(rfq.suppliers).toHaveLength(4);
    expect(approvals[0]).toMatchObject({ type: "send_rfq", status: "pending" });
    expect(await outbound("rfq")).toHaveLength(0);

    const again = await handleStockLow({ ...owner, source: "store", actor: "system" }, { productId, currentStock: 2, threshold: 10 });
    expect(again).toMatchObject({ created: false, reason: "rfq_already_open" });
  });

  it("only the owner can approve", async () => {
    const { approvals } = await getRfq(owner, rfqId);
    const id = approvals[0].id;
    await expect(decideApproval(agent, id, "approve")).rejects.toMatchObject({ status: 403 });
    await expect(decideApproval({ ...owner, source: "api", actor: "agent" }, id, "approve")).rejects.toMatchObject({ status: 403 });
    await expect(decideApproval({ ...owner, role: "staff" }, id, "approve")).rejects.toMatchObject({ status: 403 });
    expect(await outbound("rfq")).toHaveLength(0);

    await decideApproval(owner, id, "approve");
    await expect(decideApproval(gateway, id, "approve")).rejects.toMatchObject({ status: 409 });
    const { rfq } = await getRfq(owner, rfqId);
    expect(rfq.status).toBe("sent");
    const sent = await outbound("rfq");
    expect(sent).toHaveLength(4);
    expect(sent.every((m) => m.status === "simulated")).toBe(true);
    expect(sent.find((m) => m.toPhone === "+923001110001")?.text).toMatch(/^Assalam o Alaikum Ali Traders bhai, .* ko 200 pcs Blue lawn kameez, medium chahiye, Lahore delivery/);
    expect(sent.find((m) => m.toPhone === "+923451110004")?.text).toMatch(/^السلام علیکم/);
  });

  it("records a final quote and ignores a duplicate message", async () => {
    const first = await reply("quick", "bhai 790 final hai, 3 din mein delivery, delivery 1000", { flow: "rfq", refId: rfqId }, "dup-1");
    expect(first.outcome).toBe("final");
    const dup = await reply("quick", "bhai 790 final hai, 3 din mein delivery, delivery 1000", { flow: "rfq", refId: rfqId }, "dup-1");
    expect(dup.duplicate).toBe(true);
    const { rfq } = await getRfq(owner, rfqId);
    expect(rfq.quotes.filter((q) => q.supplierId === suppliers[0].id)).toHaveLength(1);
    expect(rfq.status).toBe("collecting");
  });

  it("negotiates once, never above max price, and never accepts", async () => {
    const r = await reply("negotiates", "850 ka rate hai, 5 din mein delivery, delivery free");
    expect(r.outcome).toBe("countered");
    const counters = await outbound("negotiate");
    expect(counters).toHaveLength(1);
    // Lowest competing quote (790) is above target (760), so counter at 790.
    expect(counters[0].text).toBe("Shukriya Bilal Fabrics bhai. Kya aap Rs 790 per piece tak kar sakte hain? Apna behtar rate bata dein.");
    expect(counters[0].text).not.toMatch(/order|confirm|accept|deal/i);

    const r2 = await reply("negotiates", "bhai 770 last hai");
    expect(r2.outcome).toBe("final");
    expect(await outbound("negotiate")).toHaveLength(1);
  });

  it("asks one clarifying question, then handles a decline", async () => {
    expect((await reply("silent", "kal tak bata deta hun")).outcome).toBe("clarifying");
    expect((await reply("declines", "Sorry, lawn is out of stock right now")).outcome).toBe("declined");
    const { rfq, notReplied } = await getRfq(owner, rfqId);
    expect(rfq.status).toBe("negotiating");
    expect(notReplied).toHaveLength(0);
    expect(rfq.suppliers.find((s) => s.supplierId === suppliers[3].id)?.status).toBe("clarifying");
  });

  it("closes at the deadline and recommends the lowest landed total", async () => {
    await withTenant(merchantId, (tx) => tx.rfq.update({ where: { id: rfqId }, data: { deadline: new Date(Date.now() - 1000) } }));
    await expireDue({ merchantId, source: "cron", actor: "system" });
    const { rfq, comparison } = await compareQuotes(owner, rfqId);
    expect(rfq.status).toBe("ready_for_decision");
    expect(rfq.suppliers.find((s) => s.supplierId === suppliers[3].id)?.status).toBe("no_reply");
    const bilal = comparison.rows.find((r) => r.supplierName === "Bilal Fabrics")!;
    const ali = comparison.rows.find((r) => r.supplierName === "Ali Traders")!;
    expect(bilal.landedTotal).toBe(rs(154_000)); // 770 × 200, free delivery
    expect(ali.landedTotal).toBe(rs(159_000)); // 790 × 200 + 1,000
    expect(bilal.recommended && bilal.cheapest).toBe(true);
    expect(ali.fastest).toBe(true);
    expect(comparison.recommendation).toBe("Recommended: Bilal Fabrics, lowest total (Rs 154,000), delivery in 5 days.");
  });

  it("sends the order only after the owner approves", async () => {
    const { comparison } = await compareQuotes(owner, rfqId);
    const { order, approval } = await requestOrderApproval(agent, rfqId, comparison.recommendedQuoteId!);
    expect(order.status).toBe("awaiting_approval");
    expect(await outbound("order")).toHaveLength(0);
    await expect(decideApproval(agent, approval.id, "approve")).rejects.toMatchObject({ status: 403 });
    expect(await outbound("order")).toHaveLength(0);

    await decideApproval(gateway, approval.id, "approve");
    const orders = await outbound("order");
    expect(orders).toHaveLength(1);
    expect(orders[0].text).toContain("PO-5001");
    expect(orders[0].text).toContain("total Rs 154,000");

    const confirm = await reply("negotiates", "Ji theek hai, confirm", { flow: "order", refId: order.id });
    expect(confirm.outcome).toBe("order_confirmed");
    await updateOrderStatus(owner, order.id, { status: "shipped" });
    const received = await updateOrderStatus(owner, order.id, { status: "received" });
    expect(received.status).toBe("received");
    const product = await withTenant(merchantId, (tx) => tx.supplyProduct.findUniqueOrThrow({ where: { id: productId } }));
    expect(product.stock).toBe(202); // last alert said 2 left, +200 received
    const { rfq } = await getRfq(owner, rfqId);
    expect(rfq.status).toBe("ordered");
  });

  it("keeps each merchant's data apart", async () => {
    const visible = await withTenant(otherMerchantId, (tx) => tx.rfq.count({ where: { id: rfqId } }));
    expect(visible).toBe(0);
    const suppliersSeen = await withTenant(otherMerchantId, (tx) => tx.supplier.count({ where: { id: suppliers[0].id } }));
    expect(suppliersSeen).toBe(0);
  });
});
