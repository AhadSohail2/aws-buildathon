import { z } from "zod";

export const orderStageSchema = z.enum([
  "to_confirm",
  "confirmed",
  "no_reply",
  "packed",
  "booked",
  "picked_up",
  "in_transit",
  "out_for_delivery",
  "attempt_failed",
  "delivered",
  "returned",
  "cancelled",
]);

export const agentStatusTargetSchema = z.enum(["packed", "booked", "to_confirm"]);

export const getDashboardSchema = z.object({});

export const listOrdersSchema = z.object({
  status: orderStageSchema.optional(),
  phone: z.string().min(7).max(20).optional(),
  orderNumber: z.number().int().positive().optional(),
  query: z.string().max(100).optional(),
  limit: z.number().int().min(1).max(20).default(10),
});

export const getOrderSchema = z.object({
  orderNumber: z.number().int().positive(),
});

export const getOrdersByPhoneSchema = z.object({
  phone: z.string().min(7).max(20),
  limit: z.number().int().min(1).max(20).default(5),
});

export const getCustomerSchema = z.object({
  phone: z.string().min(7).max(20),
});

export const checkStockSchema = z.object({
  query: z.string().min(1).max(100),
});

export const listLowStockSchema = z.object({
  limit: z.number().int().min(1).max(20).default(10),
});

export const confirmAndPackSchema = z.object({
  orderNumber: z.number().int().positive(),
});

export const bookParcelsSchema = z.object({
  orderNumbers: z.array(z.number().int().positive()).min(1).max(20),
});

export const sendWhatsappSchema = z.object({
  to: z.string().min(7).max(20),
  text: z.string().min(1).max(1000),
});

export const addProductSchema = z.object({
  name: z.string().trim().min(2).max(120),
  /** Selling price in rupees, for example 2490. */
  price: z.number().positive().max(20_000_000),
  stock: z.number().int().min(0).max(1_000_000),
  description: z.string().trim().max(2000).optional(),
});

export const updateProductSchema = z.object({
  sku: z.string().min(1).max(40),
  name: z.string().min(2).max(120).optional(),
  /** Price in rupees. */
  price: z.number().positive().optional(),
  description: z.string().max(5000).optional(),
  lowStockAt: z.number().int().min(0).optional(),
  status: z.enum(["draft", "active"]).optional(),
});

export const archiveProductSchema = z.object({
  sku: z.string().min(1).max(40),
});

export const updateStockSchema = z.object({
  sku: z.string().min(1).max(40),
  mode: z.enum(["add", "remove", "set"]),
  qty: z.number().int().min(0).max(1_000_000),
  reason: z.enum(["received", "correction", "damaged", "returned"]),
  note: z.string().max(300).optional(),
});

export const createOrderItemSchema = z.object({
  product: z.string().min(1).max(120),
  qty: z.number().int().min(1).max(99),
  variant: z.string().max(80).optional(),
});

export const createOrderSchema = z.object({
  phone: z.string().min(7).max(20),
  name: z.string().min(2).max(80).optional(),
  city: z.string().min(2).max(80).optional(),
  address: z.string().min(8).max(300).optional(),
  notes: z.string().max(1000).optional(),
  source: z.enum(["whatsapp", "manual"]).optional(),
  items: z.array(createOrderItemSchema).min(1).max(20),
});

export const updateOrderStatusSchema = z.object({
  orderNumber: z.number().int().positive(),
  to: agentStatusTargetSchema,
});

export const updateOrderDetailsSchema = z.object({
  orderNumber: z.number().int().positive(),
  name: z.string().min(2).max(80).optional(),
  phone: z.string().min(7).max(20).optional(),
  address: z.string().min(8).max(300).optional(),
  city: z.string().min(2).max(80).optional(),
  notes: z.string().max(1000).optional(),
});

export const cancelOrderSchema = z.object({
  orderNumber: z.number().int().positive(),
  reason: z.string().min(1).max(500).optional(),
});

export const checkInstagramConnectionSchema = z.object({});

export const generateInstagramPostSchema = z.object({
  /** Product name or SKU. Omit to generate a general Instagram post. */
  productName: z.string().min(1).max(200).optional(),
});

/** All tool input schemas — used in tests to assert no tenant/store id fields. */
export const TOOL_SCHEMAS = {
  get_dashboard: getDashboardSchema,
  list_orders: listOrdersSchema,
  get_order: getOrderSchema,
  get_orders_by_phone: getOrdersByPhoneSchema,
  get_customer: getCustomerSchema,
  check_stock: checkStockSchema,
  list_low_stock: listLowStockSchema,
  check_instagram_connection: checkInstagramConnectionSchema,
  confirm_and_pack: confirmAndPackSchema,
  book_parcels: bookParcelsSchema,
  send_whatsapp: sendWhatsappSchema,
  add_product: addProductSchema,
  update_product: updateProductSchema,
  archive_product: archiveProductSchema,
  update_stock: updateStockSchema,
  create_order: createOrderSchema,
  update_order_status: updateOrderStatusSchema,
  update_order_details: updateOrderDetailsSchema,
  cancel_order: cancelOrderSchema,
  generate_instagram_post: generateInstagramPostSchema,
} as const;

export type ToolName = keyof typeof TOOL_SCHEMAS;
