import { Prisma, withTenant, type Tx } from "@crackastore/db";
import { toJson } from "./json";

/** Same product caps as apps/web/lib/plans.ts. Unknown plans use the Starter cap. */
const PRODUCT_CAPS: Record<string, number> = {
  "Starter plan": 50,
  "Growth plan": 1000,
  "Pro plan": 10_000,
};

const PLACEHOLDER_ART = { base: "#2D6A6A", stripe: "#DAD7C8" };
const MAX_RUPEES = 20_000_000;

export type CreateProductInput = {
  name: string;
  /** Selling price in rupees, for example 2490. */
  priceRupees: number;
  stock: number;
  description?: string;
};

export type CreatedProduct = {
  ok: true;
  name: string;
  sku: string;
  /** Price in rupees. */
  price: number;
  stock: number;
};

export type CreateProductResult = CreatedProduct | { ok: false; error: string };

/** Next store SKU: P-0001, P-0002, … one higher than the highest P- code. */
export function nextProductSku(existing: readonly string[]): string {
  let max = 0;
  for (const sku of existing) {
    const match = /^P-(\d+)$/i.exec(sku.trim());
    if (!match) continue;
    const n = Number(match[1]);
    if (Number.isInteger(n) && n > max) max = n;
  }
  return formatSku(max + 1);
}

/**
 * Create an active catalog product for this store.
 * SKU and URL are assigned here. The caller does not choose a SKU.
 */
export async function createProduct(
  tenantId: string,
  input: CreateProductInput,
): Promise<CreateProductResult> {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 120) {
    return { ok: false, error: "Give the product a name (2–120 characters)." };
  }
  const paisa = rupeesToPaisa(input.priceRupees);
  if (paisa === null) {
    return { ok: false, error: "Enter a price in rupees, for example 2490." };
  }
  if (!Number.isInteger(input.stock) || input.stock < 0 || input.stock > 1_000_000) {
    return { ok: false, error: "Stock must be a whole number." };
  }
  const description = (input.description ?? "").trim().slice(0, 2000);

  return withTenant(tenantId, async (tx) => {
    const tenant = await tx.tenant.findUnique({
      where: { id: tenantId },
      select: { planName: true },
    });
    const planName = tenant?.planName ?? "Starter plan";
    const cap = PRODUCT_CAPS[planName] ?? PRODUCT_CAPS["Starter plan"]!;
    const current = await tx.product.count();
    if (current + 1 > cap) {
      const left = Math.max(0, cap - current);
      return {
        ok: false,
        error: `Your ${planName} allows ${cap.toLocaleString("en-US")} products (${left} left). Upgrade in Settings → Billing to add more.`,
      };
    }

    const base = slugifyProductName(name);
    let slug = await uniqueSlug(tx, base);
    const rows = await tx.product.findMany({ select: { sku: true } });
    let sku = nextProductSku(rows.map((row) => row.sku));

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const created = await tx.product.create({
          data: {
            tenantId,
            name,
            slug,
            sku,
            status: "active",
            price: paisa,
            description,
            stock: input.stock,
            art: toJson(PLACEHOLDER_ART),
          },
          select: { id: true, name: true, sku: true, stock: true },
        });
        if (input.stock > 0) {
          await tx.inventoryEvent.create({
            data: {
              tenantId,
              productId: created.id,
              delta: input.stock,
              stockAfter: input.stock,
              reason: "received",
              note: "Opening stock",
              actor: "WhatsApp admin",
            },
          });
        }
        return {
          ok: true as const,
          name: created.name,
          sku: created.sku,
          price: paisa / 100,
          stock: created.stock,
        };
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        const target = uniqueTarget(error);
        if (target.includes("slug")) slug = withSuffix(base, attempt + 2);
        else sku = formatSku(skuNumber(sku) + 1);
      }
    }

    return { ok: false, error: "Could not save the product. Please try again." };
  });
}

function formatSku(n: number): string {
  return `P-${String(n).padStart(4, "0")}`;
}

function skuNumber(sku: string): number {
  const match = /^P-(\d+)$/i.exec(sku.trim());
  return match ? Number(match[1]) : 0;
}

function rupeesToPaisa(rupees: number): number | null {
  if (!Number.isFinite(rupees) || rupees <= 0 || rupees > MAX_RUPEES) return null;
  const paisa = Math.round(rupees * 100);
  if (!Number.isSafeInteger(paisa) || paisa <= 0) return null;
  return paisa;
}

function slugifyProductName(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || "product";
}

function withSuffix(base: string, n: number): string {
  const suffix = `-${n}`;
  return `${base.slice(0, 80 - suffix.length)}${suffix}`;
}

async function uniqueSlug(tx: Tx, base: string): Promise<string> {
  for (let n = 1; n < 100; n++) {
    const slug = n === 1 ? base : withSuffix(base, n);
    const taken = await tx.product.findFirst({ where: { slug }, select: { id: true } });
    if (!taken) return slug;
  }
  return withSuffix(base, 100);
}

function isUniqueViolation(error: unknown): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function uniqueTarget(error: Prisma.PrismaClientKnownRequestError): string {
  const target = (error.meta as { target?: unknown } | undefined)?.target;
  return Array.isArray(target) ? target.join(",") : String(target ?? "");
}
