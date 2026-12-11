import { z } from "zod";

export const orderStageSchema = z.enum([
  "to_confirm",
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

export const getCodSummarySchema = z.object({});

export const listDisputesSchema = z.object({});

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

/** All tool input schemas — used in tests to assert no tenant/store id fields. */
export const TOOL_SCHEMAS = {
  get_dashboard: getDashboardSchema,
  list_orders: listOrdersSchema,
  get_order: getOrderSchema,
  get_cod_summary: getCodSummarySchema,
  list_disputes: listDisputesSchema,
  get_customer: getCustomerSchema,
  check_stock: checkStockSchema,
  list_low_stock: listLowStockSchema,
  confirm_and_pack: confirmAndPackSchema,
  book_parcels: bookParcelsSchema,
  send_whatsapp: sendWhatsappSchema,
  add_product: addProductSchema,
} as const;

export type ToolName = keyof typeof TOOL_SCHEMAS;
