import { handle, json, requireMerchant } from "@/lib/api/http";
import { SupplyError } from "@/lib/supply/context";
import { importSuppliersCsv } from "@/lib/supply/suppliers";

/** POST a CSV (text/csv body, or multipart with a "file" field): name, phone, city, categories. */
export const POST = handle(async (req: Request) => {
  const ctx = await requireMerchant(req);
  let csv: string;
  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const file = (await req.formData()).get("file");
    if (!(file instanceof File)) throw new SupplyError('Attach the CSV as "file"');
    if (file.size > 1_000_000) throw new SupplyError("The CSV is larger than 1 MB");
    csv = await file.text();
  } else csv = await req.text();
  return json(await importSuppliersCsv(ctx, csv));
});
