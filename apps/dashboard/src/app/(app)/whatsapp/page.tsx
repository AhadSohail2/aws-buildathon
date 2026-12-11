import { PageHeader } from "@/components/page-header";
import { WhatsAppPanel } from "@/components/whatsapp-panel";

export default function WhatsAppPage() {
  return (
    <div>
      <PageHeader
        title="WhatsApp"
        description="Connect your store WhatsApp, scan the QR code, and review recent chats."
      />
      <WhatsAppPanel />
    </div>
  );
}
