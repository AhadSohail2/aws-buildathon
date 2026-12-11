import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";

export default function ProductsPage() {
  return (
    <div>
      <PageHeader
        title="Products"
        description="Manage your catalog and variant stock levels."
      />
      <EmptyState
        title="No products yet"
        description="Add products and variants here. Inventory is shared across WhatsApp and website orders."
      />
    </div>
  );
}
