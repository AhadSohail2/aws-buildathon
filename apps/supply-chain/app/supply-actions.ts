"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { dashboardCtx } from "@/lib/dashboard";
import { createApiKey, revokeApiKey } from "@/lib/supply/apiKeys";
import { decideApproval } from "@/lib/supply/approvals";
import { SupplyError, db, type SupplyCtx } from "@/lib/supply/context";
import { seedDemo } from "@/lib/supply/demo";
import { whatsappMode } from "@/lib/supply/gateway";
import { processInbound, receiveInbound } from "@/lib/supply/inbound";
import { handleStockLow } from "@/lib/supply/lowStock";
import { addProduct, importStoreProducts, updateProduct, updateSettings } from "@/lib/supply/products";
import { requestOrderApproval, updateOrderStatus } from "@/lib/supply/purchaseOrders";
import { cancelRfq, createRfqDraft } from "@/lib/supply/rfq";
import {
  addSupplier,
  deleteSupplier,
  importSuppliersCsv,
  linkSupplierProduct,
  unlinkSupplierProduct,
  updateSupplier,
} from "@/lib/supply/suppliers";

/**
 * Dashboard Server Actions: thin wrappers over lib/supply, the same
 * functions the REST API and the MCP tools call.
 */

export type ActionState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  message?: string;
  /** Shown once, e.g. a new API key. */
  secret?: string;
} | null;

function failure(e: unknown): ActionState {
  if (e instanceof ZodError) {
    const fieldErrors: Record<string, string> = {};
    for (const i of e.issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors };
  }
  if (e instanceof SupplyError) return { ok: false, error: e.message };
  console.error("supply action failed", e);
  return { ok: false, error: "Something went wrong. Please try again." };
}

async function act(path: string, fn: (ctx: SupplyCtx) => Promise<ActionState | void>): Promise<ActionState> {
  const ctx = await dashboardCtx(path);
  let result: ActionState | void;
  try {
    result = await fn(ctx);
  } catch (e) {
    return failure(e);
  }
  revalidatePath("/", "layout");
  return result ?? { ok: true };
}

const text = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
};
const id = (f: FormData) => String(f.get("id") ?? "");

// ---------- suppliers ----------
function supplierFields(f: FormData) {
  return {
    name: text(f, "name"),
    phone: text(f, "phone"),
    city: text(f, "city"),
    categories: text(f, "categories") ?? "",
    language: text(f, "language"),
    notes: text(f, "notes") ?? "",
  };
}

export async function addSupplierAction(_: ActionState, f: FormData): Promise<ActionState> {
  return act("/supply/suppliers", async (ctx) => {
    const s = await addSupplier(ctx, supplierFields(f));
    return { ok: true, message: `Added ${s.name}.` };
  });
}

export async function updateSupplierAction(_: ActionState, f: FormData): Promise<ActionState> {
  return act("/supply/suppliers", async (ctx) => {
    await updateSupplier(ctx, id(f), supplierFields(f));
    return { ok: true, message: "Saved." };
  });
}

export async function deleteSupplierAction(_: ActionState, f: FormData): Promise<ActionState> {
  const r = await act("/supply/suppliers", async (ctx) => {
    await deleteSupplier(ctx, id(f));
  });
  if (r?.ok) redirect("/supply/suppliers");
  return r;
}

export async function importSuppliersAction(_: ActionState, f: FormData): Promise<ActionState> {
  return act("/supply/suppliers", async (ctx) => {
    const file = f.get("file");
    let csv = text(f, "csv") ?? "";
    if (file instanceof File && file.size > 0) {
      if (file.size > 1_000_000) throw new SupplyError("The CSV is larger than 1 MB");
      csv = await file.text();
    }
    if (!csv.trim()) throw new SupplyError("Paste CSV rows or choose a file");
    const r = await importSuppliersCsv(ctx, csv);
    const skipped = r.skipped.length ? ` Skipped ${r.skipped.length}: ${r.skipped.slice(0, 5).map((s) => `line ${s.line} (${s.reason})`).join(", ")}${r.skipped.length > 5 ? "…" : ""}.` : "";
    return { ok: true, message: `Imported ${r.created} supplier(s).${skipped}` };
  });
}

export async function linkProductAction(_: ActionState, f: FormData): Promise<ActionState> {
  return act("/supply/suppliers", async (ctx) => {
    await linkSupplierProduct(ctx, {
      supplierId: id(f),
      productId: text(f, "productId"),
      lastPrice: text(f, "lastPrice"),
      minOrderQty: text(f, "minOrderQty"),
      leadTimeDays: text(f, "leadTimeDays"),
    });
    return { ok: true, message: "Product linked." };
  });
}

export async function unlinkProductAction(_: ActionState, f: FormData): Promise<ActionState> {
  return act("/supply/suppliers", async (ctx) => {
    await unlinkSupplierProduct(ctx, id(f), String(f.get("productId") ?? ""));
  });
}

// ---------- products ----------
function productFields(f: FormData) {
  return {
    name: text(f, "name"),
    variant: text(f, "variant") ?? "",
    sku: text(f, "sku"),
    stock: text(f, "stock"),
    lowStockAt: text(f, "lowStockAt"),
    reorderQty: text(f, "reorderQty"),
    targetPrice: text(f, "targetPrice"),
    maxPrice: text(f, "maxPrice"),
  };
}

export async function addProductAction(_: ActionState, f: FormData): Promise<ActionState> {
  return act("/supply/products", async (ctx) => {
    const p = await addProduct(ctx, productFields(f));
    return { ok: true, message: `Added ${p.name}.` };
  });
}

export async function updateProductAction(_: ActionState, f: FormData): Promise<ActionState> {
  return act("/supply/products", async (ctx) => {
    await updateProduct(ctx, id(f), productFields(f));
    return { ok: true, message: "Saved." };
  });
}

export async function importStoreProductsAction(_: ActionState, f: FormData): Promise<ActionState> {
  return act("/supply/products", async (ctx) => {
    const ids = f.getAll("storeProductId").map(String).filter(Boolean);
    if (!ids.length) throw new SupplyError("Choose at least one Store product");
    const r = await importStoreProducts(ctx, ids);
    return { ok: true, message: `Added ${r.length} product(s) from your Store.` };
  });
}

/** Demo / manual: report low stock for a product, as the Store would. */
export async function reportLowStockAction(_: ActionState, f: FormData): Promise<ActionState> {
  let rfqId: string | undefined;
  const r = await act("/supply", async (ctx) => {
    const product = await db(ctx, (tx) => tx.supplyProduct.findUnique({ where: { id: id(f) } }));
    if (!product) throw new SupplyError("Product not found", 404);
    const res = await handleStockLow({ ...ctx, actor: "system", actorName: "Low-stock check" }, {
      productId: product.id,
      currentStock: product.stock,
      threshold: product.lowStockAt,
    });
    if (res.reason === "prices_missing") throw new SupplyError("Set a target and max price on this product first");
    rfqId = res.rfqId;
  });
  if (r?.ok && rfqId) redirect(`/supply/rfqs/${rfqId}`);
  return r;
}

// ---------- RFQs ----------
export async function createRfqAction(_: ActionState, f: FormData): Promise<ActionState> {
  let rfqId: string | undefined;
  const r = await act("/supply/rfqs/new", async (ctx) => {
    const { rfq } = await createRfqDraft(ctx, {
      productId: text(f, "productId"),
      variant: text(f, "variant"),
      quantity: text(f, "quantity"),
      neededBy: text(f, "neededBy"),
      targetPrice: text(f, "targetPrice"),
      maxPrice: text(f, "maxPrice"),
      maxRounds: text(f, "maxRounds"),
      supplierIds: f.getAll("supplierIds").map(String).filter(Boolean),
    });
    rfqId = rfq.id;
  });
  if (r?.ok && rfqId) redirect(`/supply/rfqs/${rfqId}`);
  return r;
}

export async function cancelRfqAction(_: ActionState, f: FormData): Promise<ActionState> {
  return act("/supply/rfqs", async (ctx) => {
    await cancelRfq(ctx, id(f), { reason: text(f, "reason") ?? "" });
    return { ok: true, message: "RFQ cancelled." };
  });
}

export async function chooseQuoteAction(_: ActionState, f: FormData): Promise<ActionState> {
  const rfqId = id(f);
  const r = await act(`/supply/rfqs/${rfqId}/compare`, async (ctx) => {
    await requestOrderApproval(ctx, rfqId, String(f.get("quoteId") ?? ""));
  });
  if (r?.ok) redirect(`/supply/rfqs/${rfqId}`);
  return r;
}

/** Demo without WhatsApp: type a supplier's reply as if it came in. */
export async function simulateReplyAction(_: ActionState, f: FormData): Promise<ActionState> {
  return act("/supply/rfqs", async (ctx) => {
    const phone = String(f.get("phone") ?? "");
    if (whatsappMode() !== "simulate") {
      // Sending for real: only demo suppliers (who never get real messages) can be simulated.
      const demo = await db(ctx, (tx) => tx.supplier.findFirst({ where: { phone, isDemo: true }, select: { id: true } }));
      if (!demo) throw new SupplyError("Real suppliers reply on WhatsApp; only demo suppliers can be simulated");
    }
    const message = text(f, "text");
    if (!message) throw new SupplyError("Type the supplier's reply");
    const flow = String(f.get("flow") ?? "rfq");
    const r = await receiveInbound({
      merchantId: ctx.merchantId,
      from: phone,
      text: message,
      messageId: `dash-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      context: { app: "supply", flow: flow === "order" ? "order" : "rfq", refId: id(f) },
    });
    const outcome = r.id ? await processInbound(ctx.merchantId, r.id) : "duplicate";
    return { ok: true, message: `Reply recorded (${outcome.replaceAll("_", " ")}).` };
  });
}

// ---------- approvals and orders ----------
export async function decideAction(_: ActionState, f: FormData): Promise<ActionState> {
  return act("/supply/approvals", async (ctx) => {
    const decision = f.get("decision") === "approve" ? "approve" : "reject";
    const { messages } = await decideApproval(ctx, id(f), decision);
    const sent = messages.filter((m) => m.status !== "failed").length;
    const failed = messages.length - sent;
    return {
      ok: true,
      message:
        decision === "approve"
          ? `Approved.${messages.length ? ` ${sent} message(s) ${whatsappMode() === "simulate" ? "recorded (simulate mode)" : "sent"}${failed ? `, ${failed} failed` : ""}.` : ""}`
          : "Rejected. Nothing was sent.",
    };
  });
}

export async function orderStatusAction(_: ActionState, f: FormData): Promise<ActionState> {
  return act("/supply/orders", async (ctx) => {
    const o = await updateOrderStatus(ctx, id(f), { status: f.get("status") });
    return { ok: true, message: `PO-${o.number} marked ${o.status.replaceAll("_", " ")}.` };
  });
}

// ---------- settings ----------
export async function settingsAction(_: ActionState, f: FormData): Promise<ActionState> {
  return act("/settings", async (ctx) => {
    await updateSettings(ctx, {
      storeIntegration: f.get("storeIntegration") === "on",
      quoteWindowMinutes: text(f, "quoteWindowMinutes"),
      deliveryCity: text(f, "deliveryCity"),
      deliveryAddress: text(f, "deliveryAddress") ?? "",
    });
    return { ok: true, message: "Settings saved." };
  });
}

export async function loadDemoAction(): Promise<ActionState> {
  return act("/settings", async (ctx) => {
    await seedDemo(ctx, { quoteWindowMinutes: 2 });
    return { ok: true, message: "Demo data loaded: 4 suppliers and a low-stock product. Quote window set to 2 minutes." };
  });
}

export async function createApiKeyAction(_: ActionState, f: FormData): Promise<ActionState> {
  return act("/settings/api-keys", async (ctx) => {
    if (ctx.role !== "owner") throw new SupplyError("Only the store owner can create API keys", 403);
    const { key, apiKey } = await createApiKey(ctx, { name: text(f, "name") });
    return { ok: true, message: `Created "${apiKey.name}". Copy it now; it won't be shown again.`, secret: key };
  });
}

export async function revokeApiKeyAction(_: ActionState, f: FormData): Promise<ActionState> {
  return act("/settings/api-keys", async (ctx) => {
    if (ctx.role !== "owner") throw new SupplyError("Only the store owner can revoke API keys", 403);
    await revokeApiKey(ctx, id(f));
    return { ok: true, message: "Key revoked." };
  });
}
