import type { Metadata } from "next";
import { getAdminContext } from "@/lib/data/tenant";
import { PageForm } from "../page-form";

export const metadata: Metadata = { title: "Add page" };

export default async function NewPage() {
  const { tenant } = await getAdminContext();
  return <PageForm storeHost={tenant.host} theme={tenant.theme} />;
}
