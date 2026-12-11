import "server-only";

import { ResourceTemplate, type McpServer, type ServerContext } from "@modelcontextprotocol/server";
import { ZodError, z } from "zod";
import { SupplyError, db, type SupplyCtx } from "@/lib/supply/context";
import { logEvent } from "@/lib/supply/events";
import {
  presentApproval,
  presentComparison,
  presentEvent,
  presentOrder,
  presentProduct,
  presentQuote,
  presentRfq,
  presentSupplier,
} from "@/lib/supply/present";
import { getLowStockProducts } from "@/lib/supply/products";
import { requestOrderApproval, listPurchaseOrders } from "@/lib/supply/purchaseOrders";
import { cancelRfq, compareQuotes, createRfqDraft, getRfq, listRfqs } from "@/lib/supply/rfq";
import { PO_STATUSES, RFQ_STATUSES, SUPPLIER_LANGUAGES } from "@/lib/supply/schemas";
import { addSupplier, getSupplier, listSuppliers } from "@/lib/supply/suppliers";

/**
 * The Supply Chain MCP server. Every tool calls the same service functions as
 * the REST API and the dashboard, scoped to the merchant that owns the API
 * key. Agents can read, and can prepare drafts and approval requests; none of
 * these tools approves anything, messages a supplier or places an order.
 */

export const MCP_INSTRUCTIONS = `Supply chain tools for one merchant's store (Pakistan; prices in rupees).
Agents can look up suppliers, RFQs (requests for quotes), quotes and purchase orders, and can prepare drafts:
an RFQ draft or an order. Every draft waits for the store owner, who approves it on WhatsApp or in the dashboard.
Nothing is sent to a supplier and no order is placed until the owner approves. Tell the user that when you prepare one.`;

/** The merchant behind this call, from the verified API key (see route.ts). */
export function mcpCtx(ctx: ServerContext): SupplyCtx {
  const auth = ctx.http?.authInfo;
  const merchantId = auth?.extra?.merchantId;
  if (!auth || typeof merchantId !== "string") throw new SupplyError("Missing API key", 403, "unauthorized");
  return { merchantId, source: "mcp", actor: "agent", actorName: `agent (key ${auth.clientId})` };
}

type ToolResult = {
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

function toResult(summary: string, data: Record<string, unknown>): ToolResult {
  return { content: [{ type: "text", text: `${summary}\n\n${JSON.stringify(data, null, 2)}` }], structuredContent: data };
}

function errorResult(e: unknown): ToolResult {
  let message = "Something went wrong";
  if (e instanceof ZodError) message = `Invalid input: ${e.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ")}`;
  else if (e instanceof SupplyError) message = e.message;
  else console.error("mcp tool error", e);
  return { content: [{ type: "text", text: message }], isError: true };
}

/** Run a tool for the key's merchant and record the call in the event log. */
async function run(
  name: string,
  args: unknown,
  sctx: ServerContext,
  fn: (ctx: SupplyCtx) => Promise<{ summary: string; data: Record<string, unknown>; refs?: { rfqId?: string; orderId?: string } }>,
): Promise<ToolResult> {
  let ctx: SupplyCtx;
  try {
    ctx = mcpCtx(sctx);
  } catch (e) {
    return errorResult(e);
  }
  let result: ToolResult;
  let refs: { rfqId?: string; orderId?: string } = {};
  try {
    const r = await fn(ctx);
    refs = r.refs ?? {};
    result = toResult(r.summary, r.data);
  } catch (e) {
    result = errorResult(e);
  }
  const ok = !result.isError;
  await db(ctx, (tx) =>
    logEvent(tx, ctx, {
      kind: "mcp_tool_call",
      message: `MCP ${name}${ok ? "" : " failed"}`,
      rfqId: refs.rfqId,
      orderId: refs.orderId,
      data: { tool: name, args: args as object, ok, ...(ok ? {} : { error: result.content[0]?.text }) },
    }),
  ).catch((e) => console.error("mcp log failed", e));
  return result;
}

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const DRAFT = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;

export function registerSupplyTools(server: McpServer) {
  // ---------- read ----------
  server.registerTool(
    "list_suppliers",
    {
      title: "List suppliers",
      description: "List the merchant's suppliers, optionally filtered by product category (e.g. \"lawn suits\") or city.",
      inputSchema: z.object({
        category: z.string().max(60).optional().describe("Category to match, e.g. lawn suits"),
        city: z.string().max(60).optional().describe("City, e.g. Faisalabad"),
      }),
      annotations: READ,
    },
    (args, sctx) =>
      run("list_suppliers", args, sctx, async (ctx) => {
        const suppliers = (await listSuppliers(ctx, args)).map(presentSupplier);
        return { summary: `${suppliers.length} supplier(s).`, data: { suppliers } };
      }),
  );

  server.registerTool(
    "get_supplier",
    {
      title: "Get supplier",
      description: "One supplier with the products they supply, last price paid (rupees), minimum order and lead time.",
      inputSchema: z.object({ supplierId: z.string().min(1).max(64) }),
      annotations: READ,
    },
    (args, sctx) =>
      run("get_supplier", args, sctx, async (ctx) => {
        const supplier = presentSupplier(await getSupplier(ctx, args.supplierId));
        return { summary: `${supplier.name}, ${supplier.city}.`, data: { supplier } };
      }),
  );

  server.registerTool(
    "list_rfqs",
    {
      title: "List RFQs",
      description: "List requests for quotes, newest first, optionally by status.",
      inputSchema: z.object({ status: z.enum(RFQ_STATUSES).optional() }),
      annotations: READ,
    },
    (args, sctx) =>
      run("list_rfqs", args, sctx, async (ctx) => {
        const rfqs = (await listRfqs(ctx, { status: args.status })).map(presentRfq);
        return { summary: `${rfqs.length} RFQ(s).`, data: { rfqs } };
      }),
  );

  server.registerTool(
    "get_rfq_status",
    {
      title: "RFQ status",
      description:
        "Status of one RFQ: quotes received so far (rupees), which suppliers have not replied, time left before quoting closes, and the timeline.",
      inputSchema: z.object({ rfqId: z.string().min(1).max(64) }),
      annotations: READ,
    },
    (args, sctx) =>
      run("get_rfq_status", args, sctx, async (ctx) => {
        const d = await getRfq(ctx, args.rfqId);
        const rfq = presentRfq(d.rfq);
        const quotes = d.rfq.quotes.map(presentQuote);
        const mins = d.timeLeftMs == null ? null : Math.max(0, Math.round(d.timeLeftMs / 60000));
        return {
          summary: `${rfq.number} is ${rfq.status}: ${quotes.length} quote(s), ${d.notReplied.length} supplier(s) not replied${
            mins != null && mins > 0 ? `, ${mins} min left` : ""
          }.`,
          data: {
            rfq,
            suppliers: d.rfq.suppliers.map((s) => ({ id: s.supplierId, name: s.supplier.name, status: s.status })),
            quotes,
            notReplied: d.notReplied,
            minutesLeft: mins,
            approvals: d.approvals.map(presentApproval),
            timeline: d.events.slice(-20).map(presentEvent),
          },
          refs: { rfqId: d.rfq.id },
        };
      }),
  );

  server.registerTool(
    "compare_quotes",
    {
      title: "Compare quotes",
      description:
        "Side-by-side comparison of an RFQ's quotes by landed total (unit price × quantity + delivery), with the cheapest, the fastest and a recommendation.",
      inputSchema: z.object({ rfqId: z.string().min(1).max(64) }),
      annotations: READ,
    },
    (args, sctx) =>
      run("compare_quotes", args, sctx, async (ctx) => {
        const { rfq, comparison } = await compareQuotes(ctx, args.rfqId);
        const c = presentComparison(comparison);
        return { summary: c.recommendation, data: { rfq: presentRfq(rfq), comparison: c }, refs: { rfqId: rfq.id } };
      }),
  );

  server.registerTool(
    "list_purchase_orders",
    {
      title: "List purchase orders",
      description: "Purchase orders, newest first, optionally by status.",
      inputSchema: z.object({ status: z.enum(PO_STATUSES).optional() }),
      annotations: READ,
    },
    (args, sctx) =>
      run("list_purchase_orders", args, sctx, async (ctx) => {
        const orders = (await listPurchaseOrders(ctx, { status: args.status })).map(presentOrder);
        return { summary: `${orders.length} purchase order(s).`, data: { orders } };
      }),
  );

  server.registerTool(
    "get_low_stock_products",
    {
      title: "Low-stock products",
      description: "Products at or below their low-stock alert level, with the target and max price per piece (rupees).",
      inputSchema: z.object({}),
      annotations: READ,
    },
    (args, sctx) =>
      run("get_low_stock_products", args, sctx, async (ctx) => {
        const products = (await getLowStockProducts(ctx)).map(presentProduct);
        return { summary: `${products.length} product(s) low on stock.`, data: { products } };
      }),
  );

  // ---------- drafts and approval requests ----------
  server.registerTool(
    "add_supplier",
    {
      title: "Add supplier",
      description:
        "Add a supplier to the merchant's list. Phone must be a Pakistani number (03xx… or +92…). Adding a supplier does not message them.",
      inputSchema: z.object({
        name: z.string().min(2).max(80),
        phone: z.string().min(7).max(20).describe("e.g. 0300 1234567 or +923001234567"),
        city: z.string().min(2).max(60),
        categories: z.array(z.string().max(60)).max(20).default([]).describe("What they supply, e.g. [\"lawn suits\"]"),
        language: z.enum(SUPPLIER_LANGUAGES).default("roman_urdu").describe("Language for WhatsApp messages"),
        notes: z.string().max(500).optional(),
      }),
      annotations: DRAFT,
    },
    (args, sctx) =>
      run("add_supplier", args, sctx, async (ctx) => {
        const supplier = presentSupplier(await addSupplier(ctx, args));
        return { summary: `Added ${supplier.name} (${supplier.phone}).`, data: { supplier } };
      }),
  );

  server.registerTool(
    "create_rfq_draft",
    {
      title: "Prepare an RFQ (owner must approve)",
      description:
        "Prepare a request for quotes for a product. This only creates a draft and asks the store owner to approve it; nothing is sent to suppliers until the owner approves. Prices are per piece in rupees; the negotiation never goes above maxPrice. If supplierIds is left out, the product's linked suppliers are used.",
      inputSchema: z.object({
        productId: z.string().min(1).max(64).describe("Supply product id (from get_low_stock_products), or a linked Store product id"),
        quantity: z.number().int().positive().max(1_000_000),
        neededBy: z.string().describe("Date the goods are needed, YYYY-MM-DD"),
        targetPrice: z.number().positive().describe("Hoped-for price per piece, rupees"),
        maxPrice: z.number().positive().describe("Highest acceptable price per piece, rupees"),
        variant: z.string().max(80).optional(),
        maxRounds: z.number().int().min(0).max(5).optional().describe("Counter-offers per supplier (default 2)"),
        supplierIds: z.array(z.string().max(64)).max(30).optional(),
      }),
      annotations: DRAFT,
    },
    (args, sctx) =>
      run("create_rfq_draft", args, sctx, async (ctx) => {
        const { rfq, approval } = await createRfqDraft(ctx, args, { createdBy: "agent" });
        return {
          summary: `Prepared RFQ-${rfq.number}. Waiting for the owner's approval; nothing has been sent to suppliers.`,
          data: { rfq: presentRfq(rfq), approval: presentApproval(approval), sent: false },
          refs: { rfqId: rfq.id },
        };
      }),
  );

  server.registerTool(
    "request_order_approval",
    {
      title: "Prepare an order (owner must approve)",
      description:
        "Prepare a purchase order from one quote of an RFQ and ask the store owner to approve it. The order is not placed and the supplier is not messaged until the owner approves.",
      inputSchema: z.object({
        rfqId: z.string().min(1).max(64),
        quoteId: z.string().min(1).max(64).describe("From compare_quotes (recommendedQuoteId or a row's quoteId)"),
      }),
      annotations: DRAFT,
    },
    (args, sctx) =>
      run("request_order_approval", args, sctx, async (ctx) => {
        const { order, approval } = await requestOrderApproval(ctx, args.rfqId, args.quoteId);
        const o = presentOrder(order);
        return {
          summary: `Prepared ${o.number} (total Rs ${o.total?.toLocaleString("en-PK")}). Waiting for the owner's approval; no order has been placed.`,
          data: { order: o, approval: presentApproval(approval), placed: false },
          refs: { rfqId: args.rfqId, orderId: order.id },
        };
      }),
  );

  server.registerTool(
    "cancel_rfq",
    {
      title: "Cancel RFQ",
      description: "Cancel an RFQ that has no order placed yet, with a reason. Pending approvals for it are withdrawn.",
      inputSchema: z.object({ rfqId: z.string().min(1).max(64), reason: z.string().min(2).max(300) }),
      annotations: { ...DRAFT, destructiveHint: true },
    },
    (args, sctx) =>
      run("cancel_rfq", args, sctx, async (ctx) => {
        const rfq = presentRfq(await cancelRfq(ctx, args.rfqId, { reason: args.reason }));
        return { summary: `${rfq.number} cancelled.`, data: { rfq }, refs: { rfqId: args.rfqId } };
      }),
  );

  // ---------- resources ----------
  server.registerResource(
    "suppliers",
    "supply://suppliers",
    { title: "Suppliers", description: "The merchant's supplier list", mimeType: "application/json" },
    async (uri, sctx) => {
      const ctx = mcpCtx(sctx);
      const suppliers = (await listSuppliers(ctx, {})).map(presentSupplier);
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify({ suppliers }, null, 2) }] };
    },
  );

  server.registerResource(
    "rfq",
    new ResourceTemplate("supply://rfq/{id}", {
      list: async (sctx) => {
        const ctx = mcpCtx(sctx);
        const rfqs = await listRfqs(ctx);
        return {
          resources: rfqs.slice(0, 50).map((r) => ({
            uri: `supply://rfq/${r.id}`,
            name: `RFQ-${r.number}`,
            title: `RFQ-${r.number} (${r.status})`,
            mimeType: "application/json",
          })),
        };
      },
    }),
    { title: "RFQ", description: "One RFQ with quotes and comparison", mimeType: "application/json" },
    async (uri, variables, sctx) => {
      const ctx = mcpCtx(sctx);
      const id = String(Array.isArray(variables.id) ? variables.id[0] : variables.id);
      const d = await getRfq(ctx, id);
      const body = {
        rfq: presentRfq(d.rfq),
        quotes: d.rfq.quotes.map(presentQuote),
        notReplied: d.notReplied,
        comparison: presentComparison(d.comparison),
      };
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(body, null, 2) }] };
    },
  );
}
