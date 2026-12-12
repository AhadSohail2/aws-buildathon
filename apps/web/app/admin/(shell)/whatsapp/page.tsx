import { getStoreInstance, listRecentMessages } from "@crackastore/gateway";
import { Card, CardDescription, CardTitle, EmptyState, PageHeader, Pill, type PillTone } from "@crackastore/ui";
import { Info, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { getAdminContext } from "@/lib/data/tenant";
import { formatShortDate } from "@/lib/format";
import { AdminPhoneForm, ConnectForm, LiveConnection, QrActions } from "./whatsapp-client";

export const metadata: Metadata = { title: "WhatsApp" };

const STATUS: Record<string, { label: string; tone: PillTone }> = {
  created: { label: "Not connected", tone: "neutral" },
  qr: { label: "Waiting for QR scan", tone: "gold" },
  connecting: { label: "Connecting…", tone: "gold" },
  open: { label: "Connected", tone: "green" },
  close: { label: "Disconnected", tone: "red" },
};

const SETUP_STEPS = [
  {
    title: "Start a WhatsApp connection",
    body: "Click Connect WhatsApp. We create a private session for this store’s outbound messaging.",
  },
  {
    title: "Open WhatsApp on the store phone",
    body: "Use the phone number that should appear as the sender for customer chats and order updates.",
  },
  {
    title: "Link this device",
    body: "In WhatsApp go to Linked Devices → Link a Device, then scan the QR code shown on the right.",
  },
  {
    title: "Keep WhatsApp available",
    body: "Stay logged in on that phone and do not unlink this device from Linked Devices while you send messages.",
  },
] as const;

const time = (d: Date) => d.toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Karachi" });

export default async function WhatsAppPage() {
  const { tenant, role } = await getAdminContext();
  const instance = await getStoreInstance(tenant.id);
  const messages = instance ? await listRecentMessages(tenant.id, { limit: 40 }) : [];
  const canManage = role === "owner";
  const status = instance ? (STATUS[instance.status] ?? STATUS.created!) : { label: "Not connected", tone: "neutral" as const };
  const waiting = instance?.status === "qr" || instance?.status === "connecting";
  const connected = instance?.status === "open";
  const showQr = Boolean(instance && !connected && instance.qrCodeBase64);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Channels" title="WhatsApp">
        <p className="text-mute">Link your store&rsquo;s WhatsApp number. Customer chats, your admin commands and supplier quotes all run through it.</p>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-stretch">
        {/* Left: setup guide */}
        <Card className="flex flex-col gap-5">
          <div>
            <p className="text-2xs font-semibold tracking-wider text-mute uppercase">Setup guide</p>
            <CardTitle className="mt-1">Connect store WhatsApp</CardTitle>
            <CardDescription>
              Link the store WhatsApp once via QR code. We keep the session for order confirmations, customer chats and admin commands.
            </CardDescription>
          </div>

          <ol className="flex flex-col gap-4">
            {SETUP_STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-3">
                <span
                  aria-hidden
                  className="flex size-7 shrink-0 items-center justify-center rounded-full bg-whatsapp text-xs font-semibold text-card"
                >
                  {i + 1}
                </span>
                <div className="min-w-0 pt-0.5">
                  <p className="text-sm font-semibold text-ink">{step.title}</p>
                  <p className="mt-0.5 text-sm text-mute">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-auto flex gap-3 rounded-row border border-line bg-paper px-3.5 py-3">
            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-green-soft text-green">
              <Info aria-hidden className="size-3" />
            </span>
            <p className="text-xs leading-relaxed text-mute">
              Pairing uses WhatsApp Linked Devices. Keep the store phone online and logged in so messages keep flowing.
            </p>
          </div>
        </Card>

        {/* Right: connect / QR / connected */}
        <Card padding="none" className="flex flex-col overflow-hidden">
          <div className="flex items-start gap-3 border-b border-line bg-green-soft/60 px-5 py-4">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-whatsapp text-card">
              <MessageCircle aria-hidden className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-ink">WhatsApp</p>
                <Pill tone={status.tone} size="sm">
                  {status.label}
                </Pill>
              </div>
              <p className="mt-0.5 text-sm text-mute">Link the store number with a QR code for customer chats and admin commands.</p>
            </div>
          </div>

          <div className="flex flex-1 flex-col gap-4 p-6">
            {connected && instance ? (
              <>
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                  <dt className="text-mute">Linked number</dt>
                  <dd className="font-mono">{instance.connectedPhone ? `+${instance.connectedPhone.replace(/^\+/, "")}` : "—"}</dd>
                  <dt className="text-mute">Last connected</dt>
                  <dd>{instance.lastConnectedAt ? formatShortDate(instance.lastConnectedAt.toISOString()) : "—"}</dd>
                </dl>
                <p className="text-sm text-mute">No QR needed. Messages are flowing.</p>
                {canManage ? <AdminPhoneForm current={instance.adminPhone ?? ""} /> : null}
              </>
            ) : showQr && instance ? (
              <div className="flex flex-col items-center gap-4 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- a data URL from Evolution, not an optimisable asset */}
                <img
                  src={`data:image/png;base64,${instance.qrCodeBase64}`}
                  alt="WhatsApp QR code"
                  width={240}
                  height={240}
                  className="rounded-card bg-white p-2 ring-1 ring-line"
                />
                <p className="max-w-sm text-sm text-mute">Scan with WhatsApp → Linked Devices → Link a device. The code refreshes about once a minute.</p>
                <LiveConnection active={waiting} />
                {canManage ? <QrActions /> : null}
              </div>
            ) : !instance ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-5 py-4 text-center">
                <MessageCircle aria-hidden className="size-16 text-whatsapp/25" strokeWidth={1.25} />
                <div className="max-w-sm">
                  <p className="font-semibold text-ink">Connect the store WhatsApp</p>
                  <p className="mt-1 text-sm text-mute">
                    Link one store number via QR for order confirmations, customer chats and admin commands.
                  </p>
                </div>
                {canManage ? (
                  <ConnectForm />
                ) : (
                  <p className="text-sm text-mute">Not linked yet. Ask a store owner to connect WhatsApp.</p>
                )}
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-5 py-4 text-center">
                <MessageCircle aria-hidden className="size-16 text-whatsapp/25" strokeWidth={1.25} />
                <div className="max-w-sm">
                  <p className="font-semibold text-ink">Connect the store WhatsApp</p>
                  <p className="mt-1 text-sm text-mute">
                    Generate a QR code, then scan it from WhatsApp on the store phone.
                  </p>
                </div>
                <LiveConnection active={waiting} />
                {canManage ? (
                  <div className="flex flex-col items-center gap-4">
                    <QrActions showConnect />
                    <AdminPhoneForm current={instance.adminPhone ?? ""} />
                  </div>
                ) : (
                  <p className="text-sm text-mute">Ask a store owner to generate a QR code.</p>
                )}
              </div>
            )}
          </div>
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
