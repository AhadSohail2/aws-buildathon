import { getChatSession, listRecentMessages } from "@crackastore/gateway";
import { Card, EmptyState, PageHeader, Pill, cx } from "@crackastore/ui";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminContext } from "@/lib/data/tenant";
import { formatTime, relativeDay } from "@/lib/format";
import { chatsBackHref } from "@/lib/whatsapp/query";

export const metadata: Metadata = { title: "Chat" };

const THREAD_LIMIT = 200;

function dayKey(iso: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

export default async function WhatsAppChatPage({
  params,
  searchParams,
}: PageProps<"/admin/whatsapp/chats/[sessionId]">) {
  const [{ sessionId }, sp] = await Promise.all([params, searchParams]);
  const { tenant, repo } = await getAdminContext();
  const session = await getChatSession(tenant.id, sessionId);
  if (!session) notFound();

  // Newest first from the DB, then reverse so the thread reads top→bottom.
  const recent = await listRecentMessages(tenant.id, {
    sessionId: session.id,
    limit: THREAD_LIMIT,
    order: "desc",
  });
  const messages = [...recent].reverse();
  const now = repo.now();
  const phone = `+${session.phone.replace(/^\+/, "")}`;
  const title = session.displayName || phone;
  const backHref = chatsBackHref(sp);

  const thread = messages.map((m, i) => {
    const iso = m.createdAt.toISOString();
    const day = dayKey(iso);
    const prev = messages[i - 1];
    const showDay = !prev || dayKey(prev.createdAt.toISOString()) !== day;
    return { m, iso, showDay };
  });

  return (
    <div className="flex flex-col gap-6">
      <Link href={backHref} className="inline-flex items-center gap-1.5 self-start text-sm text-mute hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Chats
      </Link>

      <PageHeader eyebrow={`WhatsApp · ${phone}`} title={title}>
        {session.participantRole === "admin" ? (
          <Pill tone="blue">Admin</Pill>
        ) : (
          <Pill tone="neutral">Customer</Pill>
        )}
        {session.displayName ? <Pill tone="neutral">{phone}</Pill> : null}
      </PageHeader>

      <Card className="flex flex-col gap-1">
        {thread.length === 0 ? (
          <EmptyState title="No messages yet">This chat has no stored messages.</EmptyState>
        ) : (
          <ul className="flex flex-col gap-3">
            {thread.map(({ m, iso, showDay }) => {
              const outbound = m.direction === "outbound";
              return (
                <li key={m.id} className="flex flex-col gap-3">
                  {showDay ? (
                    <p className="self-center rounded-pill bg-paper px-3 py-1 text-2xs font-medium tracking-wide text-mute uppercase">
                      {relativeDay(iso, now)}
                    </p>
                  ) : null}
                  <div className={cx("flex", outbound ? "justify-end" : "justify-start")}>
                    <div
                      className={cx(
                        "max-w-[min(100%,36rem)] rounded-row px-3.5 py-2.5 text-sm",
                        outbound ? "bg-green-soft text-ink" : "bg-paper text-ink",
                      )}
                    >
                      <p className="mb-1 text-2xs font-semibold tracking-wide text-mute uppercase">
                        {outbound ? "You" : title}
                        <span className="ms-2 font-normal normal-case tracking-normal">{formatTime(iso)}</span>
                      </p>
                      <p className="whitespace-pre-wrap break-words">
                        {m.body?.trim() || <em className="text-mute">({m.messageType})</em>}
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {recent.length >= THREAD_LIMIT ? (
          <p className="mt-4 text-center text-xs text-mute">Showing the latest {THREAD_LIMIT} messages in this chat.</p>
        ) : null}
      </Card>
    </div>
  );
}
