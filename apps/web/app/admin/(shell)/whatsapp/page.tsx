import { countChatSessions, getStoreInstance, listChatSessions } from "@crackastore/gateway";
import {
  ButtonLink,
  Card,
  CardDescription,
  CardTitle,
  EmptyState,
  FilterTabs,
  PageHeader,
  Pagination,
  Pill,
  type PillTone,
} from "@crackastore/ui";
import { Info, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { getAdminContext } from "@/lib/data/tenant";
import { formatShortDate, formatWhen } from "@/lib/format";
import { CHATS_PER_PAGE, CHAT_VIEWS, parseWhatsAppQuery, whatsappHref } from "@/lib/whatsapp/query";
import { ChatsFilters, ChatsTable, previewMessage, type ChatRow } from "./chats-table";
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

export default async function WhatsAppPage({ searchParams }: PageProps<"/admin/whatsapp">) {
  const query = parseWhatsAppQuery(await searchParams);
  const { tenant, role, repo } = await getAdminContext();
  const instance = await getStoreInstance(tenant.id);
  const canManage = role === "owner";
  const status = instance ? (STATUS[instance.status] ?? STATUS.created!) : { label: "Not connected", tone: "neutral" as const };
  const waiting = instance?.status === "qr" || instance?.status === "connecting";
  const connected = instance?.status === "open";
  const showQr = Boolean(instance && !connected && instance.qrCodeBase64);

  const [sessions, counts] = instance
    ? await Promise.all([
        listChatSessions(tenant.id, {
          role: query.view,
          q: query.q,
          take: CHATS_PER_PAGE,
          skip: (query.page - 1) * CHATS_PER_PAGE,
        }),
        countChatSessions(tenant.id, { q: query.q }),
      ])
    : [[], { all: 0, customer: 0, admin: 0 } as const];

  const now = repo.now();
  const total = counts[query.view];
  const pages = Math.max(1, Math.ceil(total / CHATS_PER_PAGE));
  const rows: ChatRow[] = sessions.map((s) => ({
    id: s.id,
    phone: s.phone,
    displayName: s.displayName,
    participantRole: s.participantRole,
    lastMessagePreview: previewMessage(s.lastMessage?.body, s.lastMessage?.messageType ?? "text"),
    lastActivityLabel: s.lastMessageAt ? formatWhen(s.lastMessageAt.toISOString(), now).toLowerCase() : "—",
  }));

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

      <section className="flex flex-col gap-4">
        <div>
          <CardTitle>Chats</CardTitle>
          <CardDescription>Conversations on this WhatsApp number. Open a row for the full thread.</CardDescription>
        </div>

        <FilterTabs
          label="Chat role"
          tabs={CHAT_VIEWS.map((v) => ({
            href: whatsappHref(query, { view: v.id }),
            label: v.label,
            count: counts[v.id],
            active: query.view === v.id,
          }))}
        />
        <ChatsFilters key={whatsappHref(query)} query={query} />

        <Card>
          {rows.length ? (
            <ChatsTable rows={rows} query={query} />
          ) : !instance ? (
            <EmptyState title="No chats yet">Connect WhatsApp first. Conversations appear here once people write to the number.</EmptyState>
          ) : counts.all === 0 && !query.q ? (
            <EmptyState title="No chats yet">Conversations appear here once people write to this number.</EmptyState>
          ) : (
            <EmptyState
              title="No chats here"
              action={
                query.q ? (
                  <ButtonLink href={whatsappHref({ ...query, q: undefined })} variant="secondary">
                    Clear search
                  </ButtonLink>
                ) : undefined
              }
            >
              {query.q ? `Nobody matches “${query.q}”.` : "Try another tab."}
            </EmptyState>
          )}
          <Pagination
            className="mt-4"
            page={query.page}
            perPage={CHATS_PER_PAGE}
            total={total}
            prevHref={query.page > 1 ? whatsappHref(query, { page: query.page - 1 }) : undefined}
            nextHref={query.page < pages ? whatsappHref(query, { page: query.page + 1 }) : undefined}
          />
        </Card>
      </section>
    </div>
  );
}
