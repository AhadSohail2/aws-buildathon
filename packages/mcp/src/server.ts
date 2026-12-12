import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { StoreAgentContext } from "./context";
import {
  addProductSchema,
  archiveProductSchema,
  bookParcelsSchema,
  cancelOrderSchema,
  checkInstagramConnectionSchema,
  checkStockSchema,
  confirmAndPackSchema,
  createOrderSchema,
  generateInstagramPostSchema,
  getCustomerSchema,
  getDashboardSchema,
  getOrderSchema,
  getOrdersByPhoneSchema,
  listLowStockSchema,
  listOrdersSchema,
  sendWhatsappSchema,
  updateOrderDetailsSchema,
  updateOrderStatusSchema,
  updateProductSchema,
  updateStockSchema,
} from "./tools/schemas";
import {
  runCheckStock,
  runGetCustomer,
  runGetDashboard,
  runGetOrder,
  runGetOrdersByPhone,
  runListLowStock,
  runListOrders,
} from "./tools/reads";
import {
  runCheckInstagramConnection,
  runGenerateInstagramPost,
} from "./tools/instagram";
import {
  runAddProduct,
  runArchiveProduct,
  runBookParcels,
  runCancelOrder,
  runConfirmAndPack,
  runCreateOrder,
  runSendWhatsapp,
  runUpdateOrderDetails,
  runUpdateOrderStatus,
  runUpdateProduct,
  runUpdateStock,
} from "./tools/writes";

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
      description: "Today's store summary: orders, to-confirm, ready to ship, and attention items.",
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
        "List orders filtered by merchant stage, phone, order number, or free-text query. Money is PKR. Prefer get_orders_by_phone for a customer phone.",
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
      description: "Get one order by number with customer, lines, totals in PKR, and tracking.",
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
    "get_orders_by_phone",
    {
      description: "Recent orders for a customer phone (newest first). Use during confirmation flows.",
      inputSchema: getOrdersByPhoneSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runGetOrdersByPhone(ctx, args));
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
    "check_instagram_connection",
    {
      description:
        "Check whether this store's Instagram account is linked in Social Sync. Call before generating a post when unsure.",
      inputSchema: checkInstagramConnectionSchema,
    },
    async () => {
      try {
        return jsonToolResult(await runCheckInstagramConnection(ctx));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "generate_instagram_post",
    {
      description:
        "Generate an Instagram draft (image + caption). Optional productName (name or SKU). Does not upload until the admin replies YES / approve. If Instagram is not linked, returns a clear error.",
      inputSchema: generateInstagramPostSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runGenerateInstagramPost(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "confirm_and_pack",
    {
      description: "Propose packing a pending order. Does not pack until the admin replies YES in chat.",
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
        "Propose booking packed orders. Does not book until the admin replies YES.",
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

  server.registerTool(
    "update_product",
    {
      description: "Propose updating a product by SKU (name, price, description, low stock, status). Requires YES.",
      inputSchema: updateProductSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runUpdateProduct(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "archive_product",
    {
      description:
        "Propose hiding a product (draft). Stock kept. Requires YES. Already-draft returns without confirmation.",
      inputSchema: archiveProductSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runArchiveProduct(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "update_stock",
    {
      description: "Propose a stock add/remove/set by SKU with reason. Requires YES.",
      inputSchema: updateStockSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runUpdateStock(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "create_order",
    {
      description:
        "Propose creating a COD order (phone + items; also needs name, city, address). Requires YES. Source whatsapp or manual.",
      inputSchema: createOrderSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runCreateOrder(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "update_order_status",
    {
      description:
        "Propose packed, booked, or back to_confirm only. Not courier stages. Cancel via cancel_order. Requires YES.",
      inputSchema: updateOrderStatusSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runUpdateOrderStatus(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "update_order_details",
    {
      description: "Propose updating name/phone/address/city/notes on a pending order. Requires YES.",
      inputSchema: updateOrderDetailsSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runUpdateOrderDetails(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  server.registerTool(
    "cancel_order",
    {
      description:
        "Propose cancelling an order with a reason. YES cancels; NO keeps it. Stock goes back on the shelf.",
      inputSchema: cancelOrderSchema,
    },
    async (args) => {
      try {
        return jsonToolResult(await runCancelOrder(ctx, args));
      } catch (e) {
        return jsonToolError(e);
      }
    },
  );

  return server;
}

/**
 * Connect an in-memory MCP client to a freshly built admin server.
 * Useful for tests and for runAdminTurn.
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
