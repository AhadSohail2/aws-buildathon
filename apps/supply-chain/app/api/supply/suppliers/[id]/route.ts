import { handle, json, readJson, requireMerchant } from "@/lib/api/http";
import { presentSupplier } from "@/lib/supply/present";
import { deleteSupplier, getSupplier, updateSupplier } from "@/lib/supply/suppliers";

type Ctx = RouteContext<"/api/supply/suppliers/[id]">;

export const GET = handle(async (req: Request, { params }: Ctx) => {
  const ctx = await requireMerchant(req);
  const { id } = await params;
  return json({ supplier: presentSupplier(await getSupplier(ctx, id)) });
});

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const ctx = await requireMerchant(req);
  const { id } = await params;
  return json({ supplier: presentSupplier(await updateSupplier(ctx, id, await readJson(req))) });
});

export const DELETE = handle(async (req: Request, { params }: Ctx) => {
  const ctx = await requireMerchant(req);
  const { id } = await params;
  return json(await deleteSupplier(ctx, id));
});
