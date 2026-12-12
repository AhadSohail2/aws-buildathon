/**
 * Single source of truth for admin MCP tool names and who may use them later.
 * Prompt and README should derive from this list.
 */

export type ToolAudience = "admin_only" | "admin_now_lead_later";

export type ToolCatalogEntry = {
  name: string;
  kind: "read" | "write";
  audience: ToolAudience;
  summary: string;
};

export const ADMIN_TOOL_CATALOG: ToolCatalogEntry[] = [
  { name: "get_dashboard", kind: "read", audience: "admin_only", summary: "Today's store summary" },
  { name: "list_orders", kind: "read", audience: "admin_only", summary: "List/filter orders (stage, phone, number, query)" },
  { name: "get_order", kind: "read", audience: "admin_only", summary: "One order by number" },
  { name: "get_orders_by_phone", kind: "read", audience: "admin_now_lead_later", summary: "Recent orders for a customer phone" },
  { name: "get_customer", kind: "read", audience: "admin_only", summary: "Customer by phone" },
  { name: "check_stock", kind: "read", audience: "admin_now_lead_later", summary: "Search products and stock" },
  { name: "list_low_stock", kind: "read", audience: "admin_only", summary: "Low-stock products" },
  {
    name: "check_instagram_connection",
    kind: "read",
    audience: "admin_only",
    summary: "Whether Instagram is linked in Social Sync",
  },
  { name: "confirm_and_pack", kind: "write", audience: "admin_only", summary: "Pack a to-confirm order" },
  { name: "book_parcels", kind: "write", audience: "admin_only", summary: "Book packed parcels with courier" },
  { name: "send_whatsapp", kind: "write", audience: "admin_only", summary: "Message a customer on WhatsApp" },
  { name: "add_product", kind: "write", audience: "admin_only", summary: "Create a product" },
  { name: "update_product", kind: "write", audience: "admin_only", summary: "Update a product by SKU" },
  { name: "archive_product", kind: "write", audience: "admin_only", summary: "Hide a product (draft)" },
  { name: "update_stock", kind: "write", audience: "admin_only", summary: "Adjust stock by SKU" },
  { name: "create_order", kind: "write", audience: "admin_now_lead_later", summary: "Create a COD order" },
  { name: "update_order_status", kind: "write", audience: "admin_only", summary: "packed / booked / back to confirm" },
  { name: "update_order_details", kind: "write", audience: "admin_now_lead_later", summary: "Edit pending order customer fields" },
  { name: "cancel_order", kind: "write", audience: "admin_only", summary: "Cancel an order with reason" },
  {
    name: "generate_instagram_post",
    kind: "write",
    audience: "admin_only",
    summary: "Generate an Instagram draft (optional product name); upload after YES",
  },
];

export const WRITE_TOOL_NAMES = ADMIN_TOOL_CATALOG.filter((t) => t.kind === "write").map((t) => t.name);

export const LEAD_REUSABLE_TOOLS = ADMIN_TOOL_CATALOG.filter(
  (t) => t.audience === "admin_now_lead_later",
).map((t) => t.name);
