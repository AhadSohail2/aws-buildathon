import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { StoreAgentContext } from "./context";
import {
  addProductSchema,
  bookParcelsSchema,
  checkStockSchema,
  confirmAndPackSchema,
  getCodSummarySchema,
  getCustomerSchema,
  getDashboardSchema,
  getOrderSchema,
  listDisputesSchema,
  listLowStockSchema,
  listOrdersSchema,
  sendWhatsappSchema,
} from "./tools/schemas";
import {
  runCheckStock,
  runGetCodSummary,
  runGetCustomer,
  runGetDashboard,
  runGetOrder,
  runListDisputes,
  runListLowStock,
  runListOrders,
} from "./tools/reads";
import { runAddProduct, runBookParcels, runConfirmAndPack, runSendWhatsapp } from "./tools/writes";

function jsonToolResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
  };
}

function jsonToolError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return {
    content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error: message }) }],
    isError: true as const,
  };
}

/**
 * Build an in-process MCP server whose tools are bound to one store/chat.
 * Tenant id is closed over — never accepted from the model.
 */
export function createAdminMcpServer(ctx: StoreAgentContext): McpServer {
  const server = new McpServer({
    name: "crackastore-admin",
    version: "0.1.0",
  });

  server.registerTool(
    "get_dashboard",
    {
      description: "Today's store summary: orders, to-confirm, ready to ship, COD waiting, attention items.",
      inputSchema: getDashboardSchema,
    },
    async () => {
      try {
        return jsonToolResult(await runGetDashboard(ctx));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "list_orders",
    {
      description:
        "List orders filtered by merchant stage, phone, order number, or free-text query. Money is PKR.",
      inputSchema: listOrdersSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runListOrders(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "get_order",
    {
      description: "Get one order by number with customer, lines, totals in PKR, courier and tracking.",
      inputSchema: getOrderSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runGetOrder(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "get_cod_summary",
    {
      description: "Open COD settlement summary (expected, remitted, short) in PKR.",
      inputSchema: getCodSummarySchema,
    },
    async () => {
      try {
        return jsonToolResult(await runGetCodSummary(ctx));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "list_disputes",
    {
      description: "List unresolved COD disputes with parcel amounts in PKR.",
      inputSchema: listDisputesSchema,
    },
    async () => {
      try {
        return jsonToolResult(await runListDisputes(ctx));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "get_customer",
    {
      description: "Look up a customer by phone: risk, spend (PKR), block status, recent addresses.",
      inputSchema: getCustomerSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runGetCustomer(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "check_stock",
    {
      description: "Search products by name, SKU, or barcode and return stock levels.",
      inputSchema: checkStockSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runCheckStock(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "list_low_stock",
    {
      description: "List products that are low on stock (above zero but at or below lowStockAt).",
      inputSchema: listLowStockSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runListLowStock(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "confirm_and_pack",
    {
      description:
        "Propose packing a pending order. Does not pack until the admin replies YES in chat.",
      inputSchema: confirmAndPackSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runConfirmAndPack(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "book_parcels",
    {
      description:
        "Propose booking packed orders with the courier. Does not book until the admin replies YES.",
      inputSchema: bookParcelsSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runBookParcels(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "add_product",
    {
      description:
        "Propose adding a catalog product from name, price in PKR rupees, stock, and an optional description. Does not save until the admin replies YES. Do not pass a SKU; the system assigns one.",
      inputSchema: addProductSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runAddProduct(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "send_whatsapp",
    {
      description:
        "Propose sending a WhatsApp text to a customer (not the admin reply). Requires YES confirmation.",
      inputSchema: sendWhatsappSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runSendWhatsapp(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  return server;
}

/**
 * Connect an in-memory MCP client to a freshly built admin server.
 * Useful for tests and for runAdminTurn (todo 5).
 */
export async function connectAdminMcpClient(ctx: StoreAgentContext): Promise<{
  server: McpServer;
  client: Client;
  close: () => Promise<void>;
}> {
  const server = createAdminMcpServer(ctx);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "crackastore-admin-agent", version: "0.1.0" });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return {
    server,
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}
