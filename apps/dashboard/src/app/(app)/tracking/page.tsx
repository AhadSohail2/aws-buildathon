import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";

export default function TrackingPage() {
  return (
    <div>
      <PageHeader
        title="Tracking"
        description="Follow parcels after dispatch until cash is recovered."
      />
      <EmptyState
        title="No shipments to track"
        description="Tracking codes and delivery updates will appear here once orders are dispatched."
      />
    </div>
  );
}
