import {
  Avatar,
  Button,
  ButtonLink,
  COURIERS,
  Card,
  CardTitle,
  CourierBadge,
  Eyebrow,
  Money,
  PageHeader,
  Pill,
  Timeline,
  buttonClassName,
} from "@crackastore/ui";
import { ExternalLink, MapPin, MessageCircle, Phone, Printer, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StripeArt } from "@/components/stripe-art";
import Link from "next/link";
import { OrderActions } from "./order-actions";
import { CopyButton, OrderLabels, OrderNote } from "./order-extras";
import { getAdminContext, storeUrl } from "@/lib/data/tenant";
import { formatDateTime, formatKg, formatTime, formatWhen, minutesAgo, orderSubtotal, orderTotal, relativeDay } from "@/lib/format";
import {
  CONFIRMATION_EVENT_LABEL,
  CONFIRMATION_STATUS_LABEL,
} from "@/lib/orders/confirmation-copy";
import { STAGE_META, stageOf } from "@/lib/orders/status";

export async function generateMetadata({ params }: PageProps<"/admin/orders/[id]">): Promise<Metadata> {
  const { id } = await params;
  return { title: `Order #${id}` };
}

export default function OrderPage({ params }: PageProps<"/admin/orders/[id]">) {
  return (
    <Suspense fallback={<OrderSkeleton />}>
      <OrderDetail params={params} />
    </Suspense>
  );
}

function OrderSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-6">
      <div className="h-24 w-80 animate-pulse rounded-card bg-sand" />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_23.75rem]">
        <div className="h-96 animate-pulse rounded-card bg-sand" />
        <div className="h-96 animate-pulse rounded-card bg-sand" />
      </div>
    </div>
  );
}

async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const number = Number(id);
  if (!Number.isInteger(number)) notFound();

  const { tenant, repo } = await getAdminContext();
  const [order, accounts, labels] = await Promise.all([repo.getOrderByNumber(number), repo.listCourierAccounts(), repo.listOrderLabels()]);
  if (!order) notFound();
  const account = accounts.find((a) => a.courier === order.courier);

  const now = repo.now();
  const courier = order.courier ? COURIERS[order.courier] : null;
  const total = orderTotal(order);
  const stage = stageOf(order);
  const status = STAGE_META[stage];
  const trackingUrl = storeUrl(tenant, `/orders/${order.id}`);
  const items = order.lines.reduce((n, l) => n + l.qty, 0);
  const history = order.customer.history;
  const lowRisk = history.returned === 0 && history.refused === 0;
  const phoneDigits = order.customer.phone.replace(/\D/g, "");

  const steps = [...order.events].reverse().map((e) => ({
    id: e.id,
    title: e.title,
    status: e.status,
    meta:
      e.status === "upcoming"
        ? e.expected
          ? `Expected ${relativeDay(e.expected, now).toLowerCase()} by ${formatTime(e.expected)}`
          : undefined
        : [e.at ? formatWhen(e.at, now) : null, e.note].filter(Boolean).join(" · "),
  }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={`Orders / #${order.number} / Placed ${formatWhen(order.placedAt, now)}`}
        title={`Order #${order.number}`}
        actions={
          <>
            <OrderActions number={order.number} stage={stage} hasCourier={Boolean(order.courier)} />
            {order.trackingNo ? (
              <ButtonLink href={`/admin/dispatch/labels?orders=${order.number}`} target="_blank" variant="secondary" icon={<Printer aria-hidden />}>
                Print label
              </ButtonLink>
            ) : null}
            <a
              href={`https://wa.me/${phoneDigits}`}
              target="_blank"
              rel="noreferrer"
              className={buttonClassName({ variant: "primary" })}
            >
              <MessageCircle aria-hidden />
              Message on WhatsApp
            </a>
          </>
        }
      >
        <Pill tone={status.tone}>{status.label}</Pill>
        <Pill tone="gold">Cash on delivery · <Money amount={total} variant="inherit" /></Pill>
        {courier ? <Pill tone="neutral">Booked with {courier.name}</Pill> : null}
        {order.confirmation?.needsAttention ? <Pill tone="red">Needs attention</Pill> : null}
      </PageHeader>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_23.75rem]">
        <div className="flex flex-col gap-5">
          <Card>
            <CardTitle>Items</CardTitle>
            <ul className="mt-4 flex flex-col gap-4">
              {order.lines.map((l) => (
                <li key={l.productId + l.variant} className="flex items-center gap-4">
                  <StripeArt art={l.art} stripes={4} className="size-18 shrink-0 rounded-input" />
                  <div className="min-w-0 flex-1">
                    <p className="text-md font-semibold">{l.name}</p>
                    <p className="text-xs text-mute">
                      {l.variant} · SKU {l.sku}
                    </p>
                  </div>
                  <span className="font-mono text-sm text-mute">× {l.qty}</span>
                  <Money amount={l.qty * l.unitPrice} className="w-24 text-end text-base" />
                </li>
              ))}
            </ul>
            <dl className="mt-5 flex flex-col gap-2 border-t border-line pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-mute">Subtotal</dt>
                <dd><Money amount={orderSubtotal(order)} /></dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-mute">
                  Delivery{courier ? ` · ${courier.name}, ${order.customer.city}` : ""}
                </dt>
                <dd><Money amount={order.deliveryFee} /></dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-row bg-gold-wash px-4 py-3.5">
              <div>
                <p className="text-sm font-semibold">Collect on delivery</p>
                <p className="text-xs text-mute">
                  Rider hands this to {courier?.name ?? "the courier"} · remitted in your next batch
                </p>
              </div>
              <Money amount={total} variant="display" className="text-stat" />
            </div>
          </Card>

          <Card className="flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <CardTitle>Parcel journey</CardTitle>
              {order.trackingNo ? <span className="font-mono text-sm text-blue">{order.trackingNo}</span> : null}
            </div>
            {steps.length ? (
              <Timeline className="mt-5" label="Parcel journey, newest first" steps={steps} />
            ) : (
              <p className="mt-4 text-sm text-mute">Book this order from Dispatch to start tracking.</p>
            )}
          </Card>

          {order.confirmation ? (
            <Card>
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <CardTitle>WhatsApp confirmation</CardTitle>
                <Pill tone={order.confirmation.needsAttention ? "red" : "neutral"}>
                  {CONFIRMATION_STATUS_LABEL[order.confirmation.status]}
                </Pill>
              </div>
              {order.confirmation.escalationReason ? (
                <p className="mt-3 rounded-row bg-red-wash px-3 py-2 text-sm text-ink">
                  {order.confirmation.escalationReason}
                </p>
              ) : null}
              {order.confirmation.events?.length ? (
                <ol className="mt-5 flex flex-col gap-3 border-s border-line ps-4">
                  {[...order.confirmation.events].reverse().map((e) => (
                    <li key={e.id} className="relative">
                      <span className="absolute -start-[1.125rem] top-1.5 size-2 rounded-full bg-ink" aria-hidden />
                      <p className="text-sm font-semibold">
                        {CONFIRMATION_EVENT_LABEL[e.type]}
                        {e.intent ? ` · ${e.intent}` : ""}
                      </p>
                      {e.note ? <p className="text-xs text-mute">{e.note}</p> : null}
                      <p className="text-xs text-mute">{formatWhen(e.createdAt, now)}</p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-4 text-sm text-mute">No confirmation events yet.</p>
              )}
            </Card>
          ) : null}
        </div>

        <div className="flex flex-col gap-5">
          <Card>
            <CardTitle>Delivery</CardTitle>
            <div className="mt-4 flex items-center gap-3">
              <Avatar tone="red" shape="circle" size="lg">
                {order.customer.name.charAt(0)}
              </Avatar>
              <div className="min-w-0">
                <p className="text-md font-semibold">{order.customer.name}</p>
                <p className="flex items-center gap-1 font-mono text-xs text-mute">
                  <a href={`tel:${order.customer.phone.replace(/\s/g, "")}`} className="hover:text-ink hover:underline">
                    {order.customer.phone}
                  </a>
                  <CopyButton value={order.customer.phone} label="Copy phone number" />
                </p>
              </div>
            </div>
            <dl className="mt-4 flex flex-col gap-3 text-sm">
              <div className="flex items-start gap-2">
                <dt>
                  <MapPin aria-label="Address" className="mt-0.5 size-4 shrink-0 stroke-[1.75] text-mute" />
                </dt>
                <dd className="min-w-0 flex-1">
                  <p className="whitespace-pre-line">{order.customer.address || "No street address given"}</p>
                  <p className="font-medium">{order.customer.city}</p>
                </dd>
                <CopyButton value={[order.customer.name, order.customer.phone, order.customer.address, order.customer.city].filter(Boolean).join("\n")} label="Copy delivery details" />
              </div>
              <div>
                <dt className="sr-only">City check</dt>
                <dd className="flex flex-wrap items-center gap-2">
                  {order.cityMatch ? (
                    <Pill tone="green">City matched · {order.cityMatch}</Pill>
                  ) : (
                    <Pill tone="red">City not matched</Pill>
                  )}
                  {order.cityInput && order.cityInput.toLowerCase() !== (order.cityMatch ?? "").toLowerCase() ? (
                    <span className="text-xs text-mute">Customer typed “{order.cityInput}”</span>
                  ) : null}
                </dd>
              </div>
            </dl>
            <Link
              href={`/admin/orders?q=${encodeURIComponent(order.customer.phone)}`}
              className="mt-4 inline-flex text-sm font-medium text-blue underline-offset-4 hover:underline"
            >
              All orders from this customer
            </Link>
          </Card>

          <Card>
            <CardTitle>Order details</CardTitle>
            <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm">
              <dt className="text-mute">Order</dt>
              <dd className="font-mono">#{order.number}</dd>
              <dt className="text-mute">Placed</dt>
              <dd>{formatDateTime(order.placedAt)}</dd>
              <dt className="text-mute">Payment</dt>
              <dd>Cash on delivery · <Money amount={total} /></dd>
              <dt className="text-mute">Items</dt>
              <dd>
                {items} item{items === 1 ? "" : "s"} · {formatKg(order.weightKg)}
              </dd>
              <dt className="text-mute">Courier</dt>
              <dd>{courier ? courier.name : order.cityMatch ? "Not booked yet" : "Fix the city to book"}</dd>
              {order.trackingNo ? (
                <>
                  <dt className="text-mute">Tracking no.</dt>
                  <dd className="flex items-center gap-1 font-mono">
                    <span className="truncate">{order.trackingNo}</span>
                    <CopyButton value={order.trackingNo} label="Copy tracking number" />
                  </dd>
                </>
              ) : null}
              {order.eta ? (
                <>
                  <dt className="text-mute">Expected</dt>
                  <dd>{formatWhen(order.eta, now)}</dd>
                </>
              ) : null}
              <dt className="text-mute">Tracking page</dt>
              <dd className="flex items-center gap-1">
                <a href={trackingUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue hover:underline">
                  Open <ExternalLink aria-hidden className="size-3.5" />
                </a>
                <CopyButton value={trackingUrl} label="Copy customer tracking link" />
              </dd>
            </dl>
          </Card>

          <Card>
            <CardTitle>Labels</CardTitle>
            <div className="mt-4">
              <OrderLabels number={order.number} applied={order.labels} labels={labels} />
            </div>
          </Card>

          <Card>
            <CardTitle>Internal note</CardTitle>
            <p className="mt-1 text-xs text-mute">Only your team sees this.</p>
            <div className="mt-3">
              <OrderNote key={order.internalNote ?? ""} number={order.number} note={order.internalNote ?? ""} />
            </div>
          </Card>

          {courier && order.courier ? (
            <Card variant="dark">
              <div className="flex items-center gap-3">
                <CourierBadge courier={order.courier} size="lg" onDark />
                <div>
                  <p className="text-md font-semibold">{courier.name}</p>
                  {account?.lastSyncedAt ? <p className="text-xs text-paper/60">Last synced {minutesAgo(account.lastSyncedAt, now)}</p> : null}
                </div>
              </div>
              {order.rider && (order.status === "out_for_delivery" || order.status === "attempt_failed") ? (
                <>
                  <div className="mt-4 rounded-row bg-ink-2 px-4 py-3">
                    <Eyebrow tone="gold">Rider</Eyebrow>
                    <p className="mt-1 text-md font-semibold">
                      {order.rider.name} · {order.rider.phoneMasked}
                    </p>
                  </div>
                  {/* The rider's real number stays with the courier; the call connects through their masked line (courier phase). */}
                  <Button variant="gold" fullWidth className="mt-4" icon={<Phone aria-hidden />}>
                    Call rider
                  </Button>
                </>
              ) : (
                <p className="mt-4 text-sm text-paper/70">
                  {order.status === "delivered"
                    ? "Delivered. The cash is with the courier until your next remittance."
                    : order.status === "returned"
                      ? "Returned to you. No COD is due on this parcel."
                      : "A rider is assigned when the parcel is out for delivery."}
                </p>
              )}
            </Card>
          ) : null}

          <Card variant={lowRisk ? "success" : "highlight"} padding="md">
            <p className="flex items-center gap-2 text-md font-semibold">
              <ShieldCheck aria-hidden className="size-4.5 stroke-[1.75]" />
              {lowRisk ? "Low return risk" : "Check before shipping"}
            </p>
            <p className="mt-1.5 text-sm">
              {history.delivered > 0 ? "Repeat customer" : "New customer"} · {history.delivered} delivered, {history.returned} returned,{" "}
              {history.refused} refused at the door.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
