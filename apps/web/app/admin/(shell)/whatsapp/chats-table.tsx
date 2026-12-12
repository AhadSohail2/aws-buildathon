"use client";

import { DataCell, DataHeader, DataRow, DataRowGroup, DataTable, Pill, col, columns, cx } from "@crackastore/ui";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { SearchBox } from "@/components/admin/search-box";
import { chatHref, whatsappHref, type WhatsAppQuery } from "@/lib/whatsapp/query";

export interface ChatRow {
  id: string;
  phone: string;
  displayName: string | null;
  participantRole: "admin" | "customer";
  lastMessagePreview: string;
  lastActivityLabel: string;
}

const cols = columns(col.fill(), col.fixed(88), col.fill(1.4), col.fixed(140), col.fixed(36));

/** Search; the role tabs are links rendered by the page. */
export function ChatsFilters({ query }: { query: WhatsAppQuery }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const go = (patch: Partial<WhatsAppQuery>) => startTransition(() => router.replace(whatsappHref(query, patch), { scroll: false }));
  return (
    <div className={cx("flex flex-wrap items-center gap-3 transition-opacity", pending && "opacity-70")}>
      <SearchBox label="Search chats" placeholder="Name or phone number" value={query.q ?? ""} onSearch={(q) => go({ q })} />
    </div>
  );
}

export function ChatsTable({ rows, query }: { rows: ChatRow[]; query: WhatsAppQuery }) {
  return (
    <div className="overflow-x-auto">
      <DataTable label="Chats" columns={cols} className="min-w-180">
        <DataHeader>
          <DataCell header>Contact</DataCell>
          <DataCell header>Role</DataCell>
          <DataCell header>Last message</DataCell>
          <DataCell header>Activity</DataCell>
          <DataCell header>
            <span className="sr-only">Open</span>
          </DataCell>
        </DataHeader>
        <DataRowGroup>
          {rows.map((c) => {
            const href = chatHref(c.id, query);
            const phone = `+${c.phone.replace(/^\+/, "")}`;
            return (
              <DataRow key={c.id} divided>
                <DataCell>
                  <Link href={href} className="block truncate font-semibold hover:underline">
                    {c.displayName || phone}
                  </Link>
                  {c.displayName ? (
                    <p className="truncate font-mono text-xs text-mute">{phone}</p>
                  ) : null}
                </DataCell>
                <DataCell>
                  {c.participantRole === "admin" ? (
                    <Pill tone="blue" size="sm">
                      Admin
                    </Pill>
                  ) : (
                    <Pill tone="neutral" size="sm">
                      Customer
                    </Pill>
                  )}
                </DataCell>
                <DataCell className="text-sm text-mute">
                  <Link href={href} className="block truncate hover:text-ink">
                    {c.lastMessagePreview}
                  </Link>
                </DataCell>
                <DataCell className="text-sm text-mute">{c.lastActivityLabel}</DataCell>
                <DataCell>
                  <Link href={href} aria-label={`Open chat with ${c.displayName || phone}`} className="inline-flex text-mute hover:text-ink">
                    <ChevronRight aria-hidden className="size-4" />
                  </Link>
                </DataCell>
              </DataRow>
            );
          })}
        </DataRowGroup>
      </DataTable>
    </div>
  );
}

function previewMessage(body: string | null | undefined, messageType: string): string {
  const text = body?.trim();
  if (text) return text.length > 80 ? `${text.slice(0, 77)}…` : text;
  if (messageType && messageType !== "text") return `(${messageType})`;
  return "—";
}

export { previewMessage };
