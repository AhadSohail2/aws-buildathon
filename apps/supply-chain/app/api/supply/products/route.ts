import { handle, json, readJson, requireMerchant } from "@/lib/api/http";
import { presentProduct } from "@/lib/supply/present";
import { addProduct, listProducts } from "@/lib/supply/products";

export const GET = handle(async (req: Request) => {
  const ctx = await requireMerchant(req);
  return json({ products: (await listProducts(ctx)).map(presentProduct) });
});

/** POST { name, variant, stock, lowStockAt, reorderQty, targetPrice, maxPrice } (prices in rupees) */
export const POST = handle(async (req: Request) => {
  const ctx = await requireMerchant(req);
  return json({ product: presentProduct(await addProduct(ctx, await readJson(req))) }, 201);
});
