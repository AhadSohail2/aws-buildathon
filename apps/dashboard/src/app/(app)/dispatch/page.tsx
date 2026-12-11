import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";

export default function DispatchPage() {
  return (
    <div>
      <PageHeader
        title="Dispatch"
        description="Prepare confirmed orders for courier handover."
      />
      <EmptyState
        title="Nothing to dispatch"
        description="Confirmed COD orders ready for shipping will show up in this queue."
      />
    </div>
  );
}
