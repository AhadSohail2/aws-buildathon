import { handle, json, readJson, requireMerchant } from "@/lib/api/http";
import { presentSupplier } from "@/lib/supply/present";
import { addSupplier, listSuppliers } from "@/lib/supply/suppliers";

/** GET ?category=&city= — list suppliers. */
export const GET = handle(async (req: Request) => {
  const ctx = await requireMerchant(req);
  const url = new URL(req.url);
  const suppliers = await listSuppliers(ctx, {
    category: url.searchParams.get("category") ?? undefined,
    city: url.searchParams.get("city") ?? undefined,
  });
  return json({ suppliers: suppliers.map(presentSupplier) });
});

/** POST { name, phone, city, categories, language, notes } */
export const POST = handle(async (req: Request) => {
  const ctx = await requireMerchant(req);
  const supplier = await addSupplier(ctx, await readJson(req));
  return json({ supplier: presentSupplier(supplier) }, 201);
});
