import { handle, json, requireMerchant } from "@/lib/api/http";
import { presentProduct } from "@/lib/supply/present";
import { getLowStockProducts } from "@/lib/supply/products";

export const GET = handle(async (req: Request) => {
  const ctx = await requireMerchant(req);
  return json({ products: (await getLowStockProducts(ctx)).map(presentProduct) });
});
