/**
 * Zod schemas shared by the REST routes, Server Actions and MCP tools.
 * Prices come in as rupees (what people and agents think in) and the
 * service layer stores them as paisa.
 */
import { z } from "zod";
import { normalizePkPhone } from "./phone";

export const SUPPLIER_LANGUAGES = ["urdu", "roman_urdu", "english"] as const;
export const RFQ_STATUSES = [
  "draft",
  "awaiting_approval",
  "sent",
  "collecting",
  "negotiating",
  "ready_for_decision",
  "ordered",
  "cancelled",
] as const;
export const PO_STATUSES = [
  "awaiting_approval",
  "approved",
  "sent",
  "confirmed_by_supplier",
  "shipped",
  "received",
  "cancelled",
] as const;

const id = z.string().trim().min(1).max(64);
const rupees = z.coerce.number().positive().max(10_000_000);

export const phoneSchema = z
  .string()
  .trim()
  .min(1, "Phone is required")
  .transform((value, ctx) => {
    const phone = normalizePkPhone(value);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "Enter a Pakistani number, e.g. +92 300 1234567" });
      return z.NEVER;
    }
    return phone;
  });

/** "lawn, kameez fabric" or ["lawn", "kameez fabric"]. */
const categories = z
  .union([z.array(z.string()), z.string()])
  .transform((v) => (Array.isArray(v) ? v : v.split(/[,;|]/)))
  .transform((list) => [...new Set(list.map((c) => c.trim().toLowerCase()).filter(Boolean))].slice(0, 20));

export const supplierInput = z.object({
  name: z.string().trim().min(2, "Name is too short").max(80),
  phone: phoneSchema,
  city: z.string().trim().min(2, "City is required").max(60),
  categories: categories.default([]),
  language: z.enum(SUPPLIER_LANGUAGES).default("roman_urdu"),
  notes: z.string().trim().max(500).default(""),
});
export type SupplierInput = z.infer<typeof supplierInput>;

// Zod 4 still applies .default() inside .partial(), so updates get their own
// schema without defaults: a field left out stays as it is.
export const supplierUpdate = z.object({
  name: supplierInput.shape.name.optional(),
  phone: phoneSchema.optional(),
  city: supplierInput.shape.city.optional(),
  categories: categories.optional(),
  language: z.enum(SUPPLIER_LANGUAGES).optional(),
  notes: z.string().trim().max(500).optional(),
});
export type SupplierUpdate = z.infer<typeof supplierUpdate>;

export const supplierFilter = z.object({
  category: z.string().trim().max(60).optional(),
  city: z.string().trim().max(60).optional(),
});

export const productInput = z.object({
  name: z.string().trim().min(2).max(120),
  variant: z.string().trim().max(80).default(""),
  sku: z.string().trim().max(60).optional(),
  stock: z.coerce.number().int().min(0).default(0),
  lowStockAt: z.coerce.number().int().min(0).default(10),
  reorderQty: z.coerce.number().int().positive().optional(),
  targetPrice: rupees.optional(),
  maxPrice: rupees.optional(),
});
export type ProductInput = z.infer<typeof productInput>;

export const productUpdate = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  variant: z.string().trim().max(80).optional(),
  sku: z.string().trim().max(60).optional(),
  stock: z.coerce.number().int().min(0).optional(),
  lowStockAt: z.coerce.number().int().min(0).optional(),
  reorderQty: z.coerce.number().int().positive().optional(),
  targetPrice: rupees.optional(),
  maxPrice: rupees.optional(),
});

export const linkSupplierProductInput = z.object({
  supplierId: id,
  productId: id,
  lastPrice: rupees.optional(),
  minOrderQty: z.coerce.number().int().positive().optional(),
  leadTimeDays: z.coerce.number().int().min(0).max(365).optional(),
});

/** A date ("2026-12-20") or an ISO timestamp. */
const futureDate = z.coerce.date().refine((d) => !Number.isNaN(d.getTime()), "Invalid date");

export const rfqDraftInput = z
  .object({
    productId: id,
    variant: z.string().trim().max(80).optional(),
    quantity: z.coerce.number().int().positive().max(1_000_000),
    neededBy: futureDate,
    targetPrice: rupees,
    maxPrice: rupees,
    maxRounds: z.coerce.number().int().min(0).max(5).default(2),
    supplierIds: z.array(id).max(30).optional(),
    deliveryCity: z.string().trim().max(60).optional(),
  })
  .refine((v) => v.maxPrice >= v.targetPrice, {
    message: "Max price must be at least the target price",
    path: ["maxPrice"],
  });
export type RfqDraftInput = z.infer<typeof rfqDraftInput>;

export const cancelRfqInput = z.object({ reason: z.string().trim().min(2).max(300) });
export const decideRfqInput = z.object({ quoteId: id });
export const approvalDecisionInput = z.object({
  decision: z.enum(["approve", "reject"]),
  /** Who decided (set by the gateway to the owner's phone). */
  decidedBy: z.string().trim().max(120).optional(),
  merchantId: id.optional(),
});

export const poStatusInput = z.object({
  status: z.enum(["confirmed_by_supplier", "shipped", "received", "cancelled"]),
});

export const inboundInput = z.object({
  merchantId: id,
  from: z.string().trim().min(5).max(40),
  text: z.string().max(4000),
  messageId: z.string().trim().min(1).max(200),
  context: z
    .object({
      app: z.string().max(40).optional(),
      flow: z.enum(["rfq", "negotiate", "order", "approval"]).optional(),
      refId: z.string().max(64).optional(),
    })
    .partial()
    .nullish(),
  receivedAt: z.coerce.date().optional(),
});
export type InboundInput = z.infer<typeof inboundInput>;

export const stockLowInput = z.object({
  merchantId: id.optional(),
  /** A Supply product id, or the Store's product id when the integration is on. */
  productId: id,
  currentStock: z.coerce.number().int().min(0),
  threshold: z.coerce.number().int().min(0),
});

export const settingsInput = z.object({
  storeIntegration: z.coerce.boolean().optional(),
  quoteWindowMinutes: z.coerce.number().int().min(1).max(7 * 24 * 60).optional(),
  deliveryCity: z.string().trim().min(2).max(60).optional(),
  deliveryAddress: z.string().trim().max(300).optional(),
});

export const apiKeyInput = z.object({ name: z.string().trim().min(2).max(60) });
