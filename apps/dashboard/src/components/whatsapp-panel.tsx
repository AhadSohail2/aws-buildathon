"use client";

import { useCallback, useEffect, useState, useTransition } from "react";

type ConnectionStatus =
  | "created"
  | "qr"
  | "connecting"
  | "open"
  | "close"
  | string;

type WhatsAppInstance = {
  id: string;
  instanceName: string;
  status: ConnectionStatus;
  adminPhone: string;
  connectedPhone: string | null;
  qrCodeBase64: string | null;
  lastConnectedAt: string | null;
};

type MessageRow = {
  id: string;
  body: string | null;
  direction: "inbound" | "outbound";
  messageType: string;
  fromMe: boolean;
  createdAt: string;
  sentAt: string | null;
  session: {
    id: string;
    phone: string;
    participantRole: "admin" | "customer";
    displayName: string | null;
  };
};

type InstanceResponse = {
  store: { id: string; slug: string; name: string };
  instance: WhatsAppInstance | null;
  error?: string;
};

const STATUS_LABEL: Record<string, string> = {
  created: "Not connected",
  qr: "Scan QR code",
  connecting: "Connecting",
  open: "Connected",
  close: "Disconnected",
};

function statusTone(status: ConnectionStatus | undefined) {
  switch (status) {
    case "open":
      return "bg-[var(--accent-soft)] text-[var(--accent)]";
    case "qr":
    case "connecting":
      return "bg-amber-50 text-amber-800";
    case "close":
      return "bg-red-50 text-[var(--danger)]";
    default:
      return "bg-[var(--surface-hover)] text-[var(--muted)]";
  }
}

function qrSrc(base64: string | null | undefined) {
  if (!base64) return null;
  return base64.startsWith("data:")
    ? base64
    : `data:image/png;base64,${base64}`;
}

async function readError(response: Response) {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error ?? `Request failed (${response.status})`;
  } catch {
    return `Request failed (${response.status})`;
  }
}

export function WhatsAppPanel() {
  const [instance, setInstance] = useState<WhatsAppInstance | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [adminPhone, setAdminPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, startTransition] = useTransition();

  const loadMessages = useCallback(async () => {
    const response = await fetch("/api/whatsapp/messages?limit=40", {
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(await readError(response));
    }
    const data = (await response.json()) as { messages: MessageRow[] };
    setMessages(data.messages);
  }, []);

  const loadInstance = useCallback(async () => {
    const response = await fetch("/api/whatsapp/instance", {
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(await readError(response));
    }
    const data = (await response.json()) as InstanceResponse;
    setInstance(data.instance);
    if (data.instance?.adminPhone) {
      setAdminPhone(data.instance.adminPhone);
    }
  }, []);

  const refresh = useCallback(async () => {
    setError(null);
    await Promise.all([loadInstance(), loadMessages()]);
  }, [loadInstance, loadMessages]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        await refresh();
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    if (instance?.status === "open") return;
    if (!instance) return;

    const timer = window.setInterval(() => {
      startTransition(() => {
        void refresh().catch(() => {
          // Keep quiet on poll failures; user can refresh manually.
        });
      });
    }, 8000);

    return () => window.clearInterval(timer);
  }, [instance, refresh]);

  function run(action: () => Promise<void>, successMessage?: string) {
    startTransition(() => {
      void (async () => {
        try {
          setError(null);
          setInfo(null);
          await action();
          if (successMessage) setInfo(successMessage);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Request failed");
        }
      })();
    });
  }

  function createInstance() {
    run(async () => {
      const response = await fetch("/api/whatsapp/instance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminPhone }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const data = (await response.json()) as { instance: WhatsAppInstance };
      setInstance(data.instance);
      setAdminPhone(data.instance.adminPhone);
      await loadMessages();
    }, "WhatsApp instance created. Scan the QR code on your phone.");
  }

  function saveAdminPhone() {
    run(async () => {
      const response = await fetch("/api/whatsapp/instance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminPhone }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const data = (await response.json()) as { instance: WhatsAppInstance };
      setInstance(data.instance);
    }, "Admin phone updated.");
  }

  function generateQr() {
    run(async () => {
      const response = await fetch("/api/whatsapp/instance/connect", {
        method: "POST",
      });
      if (!response.ok) throw new Error(await readError(response));
      const data = (await response.json()) as { instance: WhatsAppInstance };
      setInstance(data.instance);
    }, "QR refreshed. Scan with WhatsApp.");
  }

  const qr = qrSrc(instance?.qrCodeBase64);
  const busy = pending || loading;

  return (
    <div className="space-y-6">
      {error ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-[var(--danger)]" role="alert">
          {error}
        </p>
      ) : null}
      {info ? (
        <p className="rounded-md border border-[var(--border)] bg-[var(--accent-soft)] px-3 py-2 text-sm text-[var(--ink)]">
          {info}
        </p>
      ) : null}

      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Connection
            </h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Link one WhatsApp number to this store. Set the admin phone that
              may send commands later.
            </p>
          </div>
          <span
            className={`rounded-md px-2.5 py-1 text-xs font-medium ${statusTone(instance?.status)}`}
          >
            {STATUS_LABEL[instance?.status ?? ""] ??
              (loading ? "Loading…" : "Not set up")}
          </span>
        </div>

        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-[var(--muted)]">Instance</dt>
            <dd className="mt-0.5 font-medium text-[var(--ink)]">
              {instance?.instanceName ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">Connected WhatsApp</dt>
            <dd className="mt-0.5 font-medium text-[var(--ink)]">
              {instance?.connectedPhone ?? "—"}
            </dd>
          </div>
        </dl>

        <div className="mt-5 max-w-md">
          <label
            htmlFor="adminPhone"
            className="mb-1.5 block text-sm font-medium text-[var(--ink)]"
          >
            Admin phone (with country code)
          </label>
          <input
            id="adminPhone"
            type="tel"
            inputMode="tel"
            placeholder="923001234567"
            value={adminPhone}
            onChange={(event) => setAdminPhone(event.target.value)}
            className="w-full rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none ring-[var(--accent)] focus:ring-2"
          />
          <p className="mt-1.5 text-xs text-[var(--muted)]">
            Only this number is treated as admin for future tool calling.
            Customers messaging the store stay marked as customer.
          </p>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {!instance ? (
            <button
              type="button"
              disabled={busy || !adminPhone.trim()}
              onClick={createInstance}
              className="rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {pending ? "Creating…" : "Create instance"}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={busy || !adminPhone.trim()}
                onClick={saveAdminPhone}
                className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-60"
              >
                Save admin phone
              </button>
              <button
                type="button"
                disabled={busy || instance.status === "open"}
                onClick={generateQr}
                className="rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {pending ? "Working…" : "Generate QR"}
              </button>
            </>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => run(refresh)}
            className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-60"
          >
            Refresh
          </button>
        </div>
      </section>

      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="text-base font-semibold text-[var(--ink)]">QR code</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Open WhatsApp on your phone → Linked devices → Link a device, then
          scan this code.
        </p>

        <div className="mt-4 flex min-h-56 items-center justify-center rounded-md border border-dashed border-[var(--border)] bg-[var(--background)] p-4">
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qr}
              alt="WhatsApp login QR code"
              className="h-56 w-56 rounded-md bg-white p-2"
            />
          ) : (
            <p className="text-sm text-[var(--muted)]">
              {instance?.status === "open"
                ? "Already connected — QR not needed."
                : "No QR yet. Create an instance or generate a QR."}
            </p>
          )}
        </div>
      </section>

      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Recent messages
            </h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Stored in Wapas (not only Evolution). Admin vs customer is tagged
              by admin phone.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await loadMessages();
              })
            }
            className="rounded-md border border-[var(--border)] bg-white px-3 py-1.5 text-sm text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-60"
          >
            Reload
          </button>
        </div>

        {messages.length === 0 ? (
          <p className="mt-6 text-sm text-[var(--muted)]">
            No messages yet. After connecting, send a WhatsApp message to this
            number to see it here.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-[var(--border)]">
            {messages.map((message) => (
              <li key={message.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                  <span className="font-medium text-[var(--ink)]">
                    {message.session.displayName ?? message.session.phone}
                  </span>
                  <span>·</span>
                  <span>{message.session.participantRole}</span>
                  <span>·</span>
                  <span>{message.direction}</span>
                  <span>·</span>
                  <time dateTime={message.createdAt}>
                    {new Date(message.createdAt).toLocaleString()}
                  </time>
                </div>
                <p className="mt-1 text-sm text-[var(--ink)]">
                  {message.body?.trim() || `[${message.messageType}]`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
