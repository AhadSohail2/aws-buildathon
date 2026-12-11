import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";

export default function SettingsPage() {
  return (
    <div>
      <PageHeader
        title="Settings"
        description="Store preferences and account configuration."
      />
      <EmptyState
        title="Settings coming next"
        description="Store profile, notification preferences, and integrations will live here in a later phase."
      />
    </div>
  );
}
