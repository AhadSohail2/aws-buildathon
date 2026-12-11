import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";

export default function OrdersPage() {
  return (
    <div>
      <PageHeader
        title="Orders"
        description="Track WhatsApp and website orders in one place."
      />
      <EmptyState
        title="No orders yet"
        description="Orders from WhatsApp and your storefront will appear here once they start flowing in."
      />
    </div>
  );
}
