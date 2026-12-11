import type { Metadata } from "next";
import { ImportWizard } from "./import-wizard";

export const metadata: Metadata = { title: "Import products" };

export default function ImportProductsPage() {
  return <ImportWizard />;
}
