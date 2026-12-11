import { Prisma } from "@crackastore/db";
import { db, notFound, SupplyError, type SupplyCtx } from "./context";
import { logEvent } from "./events";
import { toPaisa } from "./money";
import {
  linkSupplierProductInput,
  supplierFilter,
  supplierInput,
  supplierUpdate,
  type SupplierInput,
} from "./schemas";

const duplicatePhone = () => new SupplyError("A supplier with this phone number already exists", 409, "duplicate_phone");

function isUniqueViolation(e: unknown) {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

export async function listSuppliers(ctx: SupplyCtx, filter: unknown = {}) {
  const f = supplierFilter.parse(filter);
  return db(ctx, (tx) =>
    tx.supplier.findMany({
      where: {
        ...(f.category ? { categories: { has: f.category.toLowerCase() } } : {}),
        ...(f.city ? { city: { equals: f.city, mode: "insensitive" } } : {}),
      },
      orderBy: [{ city: "asc" }, { name: "asc" }],
      include: { products: { include: { product: { select: { id: true, name: true, variant: true } } } } },
    }),
  );
}

export async function getSupplier(ctx: SupplyCtx, supplierId: string) {
  const supplier = await db(ctx, (tx) =>
    tx.supplier.findUnique({
      where: { id: supplierId },
      include: {
        products: { include: { product: { select: { id: true, name: true, variant: true } } } },
        quotes: { orderBy: { createdAt: "desc" }, take: 10, include: { rfq: { select: { number: true } } } },
        orders: { orderBy: { createdAt: "desc" }, take: 10 },
      },
    }),
  );
  if (!supplier) throw notFound("Supplier");
  return supplier;
}

export async function addSupplier(ctx: SupplyCtx, input: unknown) {
  const data = supplierInput.parse(input);
  try {
    return await db(ctx, async (tx) => {
      const supplier = await tx.supplier.create({ data: { tenantId: ctx.merchantId, ...data } });
      await logEvent(tx, ctx, { kind: "supplier_added", message: `Added supplier ${supplier.name}`, supplierId: supplier.id });
      return supplier;
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw duplicatePhone();
    throw e;
  }
}

export async function updateSupplier(ctx: SupplyCtx, supplierId: string, input: unknown) {
  const data = supplierUpdate.parse(input);
  try {
    return await db(ctx, async (tx) => {
      const found = await tx.supplier.findUnique({ where: { id: supplierId }, select: { id: true } });
      if (!found) throw notFound("Supplier");
      const supplier = await tx.supplier.update({ where: { id: supplierId }, data });
      await logEvent(tx, ctx, { kind: "supplier_updated", message: `Updated supplier ${supplier.name}`, supplierId });
      return supplier;
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw duplicatePhone();
    throw e;
  }
}

export async function deleteSupplier(ctx: SupplyCtx, supplierId: string) {
  return db(ctx, async (tx) => {
    const supplier = await tx.supplier.findUnique({
      where: { id: supplierId },
      select: { id: true, name: true, _count: { select: { orders: true } } },
    });
    if (!supplier) throw notFound("Supplier");
    if (supplier._count.orders > 0) {
      throw new SupplyError("This supplier has purchase orders, so it can't be deleted", 409, "has_orders");
    }
    await tx.supplier.delete({ where: { id: supplierId } });
    await logEvent(tx, ctx, { kind: "supplier_deleted", message: `Deleted supplier ${supplier.name}` });
    return { id: supplierId };
  });
}

/** Link a supplier to a product (what they sell, last price, MOQ, lead time). */
export async function linkSupplierProduct(ctx: SupplyCtx, input: unknown) {
  const v = linkSupplierProductInput.parse(input);
  return db(ctx, async (tx) => {
    const supplier = await tx.supplier.findUnique({ where: { id: v.supplierId }, select: { id: true } });
    const product = await tx.supplyProduct.findUnique({ where: { id: v.productId }, select: { id: true } });
    if (!supplier) throw notFound("Supplier");
    if (!product) throw notFound("Product");
    const values = {
      lastPrice: v.lastPrice != null ? toPaisa(v.lastPrice) : undefined,
      minOrderQty: v.minOrderQty,
      leadTimeDays: v.leadTimeDays,
    };
    return tx.supplierProduct.upsert({
      where: { supplierId_productId: { supplierId: v.supplierId, productId: v.productId } },
      create: { tenantId: ctx.merchantId, supplierId: v.supplierId, productId: v.productId, ...values },
      update: values,
    });
  });
}

export async function unlinkSupplierProduct(ctx: SupplyCtx, supplierId: string, productId: string) {
  return db(ctx, (tx) => tx.supplierProduct.deleteMany({ where: { supplierId, productId } }));
}

/** Split CSV text into rows; handles quoted fields with commas and "" escapes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

export interface CsvImportResult {
  created: number;
  skipped: { line: number; name: string; reason: string }[];
}

/**
 * CSV columns: name, phone, city, categories (separate several categories
 * with ";" or "|"), and optionally language. A header row is detected and
 * skipped. Rows with a bad or duplicate phone are skipped, not fatal.
 */
export async function importSuppliersCsv(ctx: SupplyCtx, csv: string): Promise<CsvImportResult> {
  const rows = parseCsv(csv);
  if (rows.length === 0) throw new SupplyError("The file is empty");
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const hasHeader = header.includes("name") && header.includes("phone");
  const col = (name: string, fallback: number) => (hasHeader ? header.indexOf(name) : fallback);
  const idx = { name: col("name", 0), phone: col("phone", 1), city: col("city", 2), categories: col("categories", 3), language: col("language", 4) };
  const body = hasHeader ? rows.slice(1) : rows;
  if (body.length > 500) throw new SupplyError("Import at most 500 suppliers at a time");

  const result: CsvImportResult = { created: 0, skipped: [] };
  const valid: { line: number; data: SupplierInput }[] = [];
  body.forEach((r, i) => {
    const line = i + (hasHeader ? 2 : 1);
    const get = (k: number) => (k >= 0 ? (r[k] ?? "").trim() : "");
    const parsed = supplierInput.safeParse({
      name: get(idx.name),
      phone: get(idx.phone),
      city: get(idx.city),
      categories: get(idx.categories).replace(/[|]/g, ";").split(";"),
      language: get(idx.language) || undefined,
    });
    if (!parsed.success) {
      result.skipped.push({ line, name: get(idx.name), reason: parsed.error.issues[0]?.message ?? "Invalid row" });
    } else valid.push({ line, data: parsed.data });
  });

  await db(ctx, async (tx) => {
    const existing = new Set(
      (await tx.supplier.findMany({ select: { phone: true } })).map((s) => s.phone),
    );
    for (const { line, data } of valid) {
      if (existing.has(data.phone)) {
        result.skipped.push({ line, name: data.name, reason: "Phone already used by another supplier" });
        continue;
      }
      await tx.supplier.create({ data: { tenantId: ctx.merchantId, ...data } });
      existing.add(data.phone);
      result.created++;
    }
    await logEvent(tx, ctx, {
      kind: "suppliers_imported",
      message: `Imported ${result.created} supplier${result.created === 1 ? "" : "s"} from CSV`,
      data: { created: result.created, skipped: result.skipped.length },
    });
  });
  result.skipped.sort((a, b) => a.line - b.line);
  return result;
}
