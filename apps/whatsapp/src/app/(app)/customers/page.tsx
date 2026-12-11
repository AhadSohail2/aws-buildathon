import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";

export default function CustomersPage() {
  return (
    <div>
      <PageHeader
        title="Customers"
        description="Customer records linked to your store orders."
      />
      <EmptyState
        title="No customers yet"
        description="Customer profiles are created from orders and will list here for follow-up."
      />
    </div>
  );
}
