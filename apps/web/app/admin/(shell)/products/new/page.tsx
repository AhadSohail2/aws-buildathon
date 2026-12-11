import type { Metadata } from "next";
import { getAdminContext } from "@/lib/data/tenant";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Add product" };

export default async function NewProductPage() {
  const { tenant } = await getAdminContext();
  return <ProductForm storeHost={tenant.host} />;
}
