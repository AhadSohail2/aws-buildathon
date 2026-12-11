import { getStoreInstance, listRecentMessages } from "@crackastore/gateway";
import { Card, CardDescription, CardTitle, EmptyState, PageHeader, Pill, type PillTone } from "@crackastore/ui";
import type { Metadata } from "next";
import { getAdminContext } from "@/lib/data/tenant";
import { formatShortDate } from "@/lib/format";
import { AdminPhoneForm, ConnectForm, LiveConnection, QrActions } from "./whatsapp-client";

export const metadata: Metadata = { title: "WhatsApp" };

const STATUS: Record<string, { label: string; tone: PillTone }> = {
  created: { label: "Not linked yet", tone: "neutral" },
  qr: { label: "Waiting for QR scan", tone: "gold" },
  connecting: { label: "Connecting…", tone: "gold" },
  open: { label: "Connected", tone: "green" },
  close: { label: "Disconnected", tone: "red" },
};

const time = (d: Date) => d.toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Karachi" });

export default async function WhatsAppPage() {
  const { tenant, role } = await getAdminContext();
  const instance = await getStoreInstance(tenant.id);
  const messages = instance ? await listRecentMessages(tenant.id, { limit: 40 }) : [];
  const canManage = role === "owner";
  const status = instance ? (STATUS[instance.status] ?? STATUS.created!) : null;
  const waiting = instance?.status === "qr" || instance?.status === "connecting";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Channels" title="WhatsApp">
        <p className="text-mute">Link your store&rsquo;s WhatsApp number. Customer chats, your admin commands and supplier quotes all run through it.</p>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <div>
            <CardTitle>Connection</CardTitle>
            <CardDescription>One WhatsApp number per store, linked like WhatsApp Web.</CardDescription>
          </div>

          {instance && status ? (
            <>
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                <dt className="text-mute">Status</dt>
                <dd>
                  <Pill tone={status.tone}>{status.label}</Pill>
                </dd>
                <dt className="text-mute">Linked number</dt>
                <dd className="font-mono">{instance.connectedPhone ? `+${instance.connectedPhone.replace(/^\+/, "")}` : "—"}</dd>
                <dt className="text-mute">Last connected</dt>
                <dd>{instance.lastConnectedAt ? formatShortDate(instance.lastConnectedAt.toISOString()) : "—"}</dd>
              </dl>
              <LiveConnection active={waiting} />
              {canManage ? <AdminPhoneForm current={instance.adminPhone ?? ""} /> : null}
            </>
          ) : canManage ? (
            <ConnectForm />
          ) : (
            <p className="text-sm text-mute">Not linked yet. Ask a store owner to connect WhatsApp.</p>
          )}
        </Card>

        <Card className="flex flex-col gap-4">
          <div>
            <CardTitle>QR code</CardTitle>
            <CardDescription>On your phone: WhatsApp → Linked devices → Link a device, then scan this code.</CardDescription>
          </div>
          {instance?.status === "open" ? (
            <p className="text-sm">
              <Pill tone="green">Linked</Pill> <span className="ms-2 text-mute">No QR needed. Messages are flowing.</span>
            </p>
          ) : instance?.qrCodeBase64 ? (
            <div className="flex flex-col items-start gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- a data URL from Evolution, not an optimisable asset */}
              <img
                src={`data:image/png;base64,${instance.qrCodeBase64}`}
                alt="WhatsApp QR code"
                width={240}
                height={240}
                className="rounded-card bg-white p-2 ring-1 ring-line"
              />
              {canManage ? <QrActions /> : null}
            </div>
          ) : instance ? (
            <div className="flex flex-col items-start gap-3">
              <p className="text-sm text-mute">No QR code right now.</p>
              {canManage ? <QrActions /> : null}
            </div>
          ) : (
            <p className="text-sm text-mute">Connect WhatsApp first; the QR code shows up here.</p>
          )}
        </Card>
      </div>

      <Card className="flex flex-col gap-4">
        <div>
          <CardTitle>Recent messages</CardTitle>
          <CardDescription>The latest 40 messages across all chats on this number.</CardDescription>
        </div>
        {messages.length === 0 ? (
          <EmptyState title="No messages yet">Messages appear here once your number is linked and people write to it.</EmptyState>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {messages.map((m) => (
              <li key={m.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5 text-sm">
                <span className="w-14 shrink-0 font-mono text-xs text-mute">{time(m.createdAt)}</span>
                <span className="font-semibold">{m.direction === "outbound" ? "You" : m.session.displayName || `+${m.session.phone}`}</span>
                {m.direction === "outbound" ? <span className="text-xs text-mute">→ +{m.session.phone}</span> : null}
                {m.session.participantRole === "admin" ? (
                  <Pill tone="blue" size="sm">
                    admin
                  </Pill>
                ) : null}
                <span className="basis-full whitespace-pre-wrap ps-17">{m.body || <em className="text-mute">({m.messageType})</em>}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
