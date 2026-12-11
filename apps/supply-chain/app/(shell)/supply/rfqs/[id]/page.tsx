import { ButtonLink, Card, PageHeader, Pill, cx } from "@crackastore/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AutoRefresh } from "@/components/auto-refresh";
import { DemoTag, Rs, Said, Section, Status, TableScroll } from "@/components/bits";
import { FormField, FormSelect } from "@/components/fields";
import { PageFallback } from "@/components/page-fallback";
import { dashboardCtx, day, languageLabel, timeLeft, when } from "@/lib/dashboard";
import { SupplyError, db } from "@/lib/supply/context";
import { whatsappMode } from "@/lib/supply/gateway";
import { getRfq } from "@/lib/supply/rfq";
import { cancelRfqAction, decideAction, simulateReplyAction } from "@/app/supply-actions";

export const metadata = { title: "RFQ" };

const LIVE = ["awaiting_approval", "sent", "collecting", "negotiating"];

export default function RfqPage(props: PageProps<"/supply/rfqs/[id]">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <Rfq {...props} />
    </Suspense>
  );
}

async function Rfq({ params }: PageProps<"/supply/rfqs/[id]">) {
  const { id } = await params;
  const ctx = await dashboardCtx(`/supply/rfqs/${id}`);
  const d = await getRfq(ctx, id).catch((e) => {
    if (e instanceof SupplyError && e.status === 404) notFound();
    throw e;
  });
  const { rfq } = d;
  const orderIds = rfq.orders.map((o) => o.id);
  const phones = rfq.suppliers.map((s) => s.supplier.phone);
  const { orderMessages, inbound } = await db(ctx, async (tx) => ({
    orderMessages: orderIds.length
      ? await tx.supplyOutboundMessage.findMany({ where: { refId: { in: orderIds } }, orderBy: { createdAt: "asc" } })
      : [],
    inbound: await tx.supplyInboundMessage.findMany({
      where: { fromPhone: { in: phones }, receivedAt: { gte: rfq.sentAt ?? rfq.createdAt } },
      orderBy: { receivedAt: "asc" },
      take: 300,
    }),
  }));
  const outbound = [...d.messages, ...orderMessages];
  const pending = d.approvals.filter((a) => a.status === "pending");
  const openOrder = rfq.orders.find((o) => ["awaiting_approval", "sent"].includes(o.status));
  const live = LIVE.includes(rfq.status) || openOrder != null;
  const left = timeLeft(d.timeLeftMs);
  const latestQuote = (supplierId: string) => [...rfq.quotes].reverse().find((q) => q.supplierId === supplierId && q.unitPrice != null);
  const canCancel = !["ordered", "cancelled"].includes(rfq.status);
  const simulate = whatsappMode() === "simulate";
  const simulatable = rfq.suppliers.filter((s) => simulate || s.supplier.isDemo);
  const canSimulate = simulatable.length > 0 && (["sent", "collecting", "negotiating"].includes(rfq.status) || rfq.orders.some((o) => o.status === "sent"));

  return (
    <>
      <PageHeader
        eyebrow={
          <>
            <Link href="/supply/rfqs" className="underline-offset-2 hover:underline">
              RFQs
            </Link>{" "}
            / RFQ-{rfq.number}
          </>
        }
        title={`${rfq.product.name}${rfq.variant ? `, ${rfq.variant}` : ""}`}
        actions={
          <>
            <AutoRefresh active={live} />
            <ButtonLink href={`/supply/rfqs/${rfq.id}/compare`} variant={rfq.status === "ready_for_decision" ? "gold" : "secondary"}>
              Compare quotes
            </ButtonLink>
          </>
        }
      >
        <Status status={rfq.status} />
        {left ? <Pill tone="blue">{left}</Pill> : null}
        {rfq.isDemo ? <DemoTag /> : null}
      </PageHeader>

      <dl className="mt-6 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Quantity", `${rfq.quantity} pcs`],
          ["Needed by", day(rfq.neededBy)],
          ["Target / pc", <Rs key="t" paisa={rfq.targetPrice} />],
          ["Max / pc", <Rs key="m" paisa={rfq.maxPrice} />],
          ["Delivery to", rfq.deliveryCity],
          ["Counter-offers", `up to ${rfq.maxRounds} per supplier`],
        ].map(([k, v]) => (
          <div key={String(k)} className="rounded-card border border-line bg-card px-4 py-3">
            <dt className="text-2xs font-semibold tracking-label text-mute uppercase">{k}</dt>
            <dd className="mt-1">{v}</dd>
          </div>
        ))}
      </dl>

      {pending.length ? (
        <Card variant="warning" className="mt-6">
          {pending.map((a) => (
            <div key={a.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold">{a.type === "send_rfq" ? "Approve sending this RFQ?" : "Approve this order?"}</p>
                <p className="mt-1 text-sm whitespace-pre-wrap">{a.summary}</p>
              </div>
              {ctx.role === "owner" ? (
                <ActionForm action={decideAction} className="flex shrink-0 gap-2">
                  <input type="hidden" name="id" value={a.id} />
                  <SubmitButton name="decision" value="approve" variant="gold">
                    Approve
                  </SubmitButton>
                  <SubmitButton name="decision" value="reject" variant="secondary">
                    Reject
                  </SubmitButton>
                </ActionForm>
              ) : (
                <p className="text-sm text-mute">Waiting for the owner.</p>
              )}
            </div>
          ))}
        </Card>
      ) : null}

      {d.comparison.recommendedQuoteId && rfq.status !== "ordered" ? (
        <Card variant="highlight" className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p>{d.comparison.recommendation}</p>
          <ButtonLink href={`/supply/rfqs/${rfq.id}/compare`} size="sm">
            Compare and choose
          </ButtonLink>
        </Card>
      ) : null}

      <Section title="Suppliers">
        <TableScroll minWidth={760}>
          <table className="w-full text-sm">
            <thead className="text-2xs font-semibold tracking-label text-mute uppercase">
              <tr>
                <th className="px-3 py-2 text-start">Supplier</th>
                <th className="px-3 py-2 text-start">Language</th>
                <th className="px-3 py-2 text-end">Latest price</th>
                <th className="px-3 py-2 text-end">Delivery</th>
                <th className="px-3 py-2 text-end">Rounds</th>
                <th className="px-3 py-2 text-start">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line bg-card">
              {rfq.suppliers.map((s) => {
                const q = latestQuote(s.supplierId);
                return (
                  <tr key={s.id}>
                    <td className="px-3 py-3">
                      <Link href={`/supply/suppliers/${s.supplierId}`} className="font-semibold underline-offset-2 hover:underline">
                        {s.supplier.name}
                      </Link>
                      <div className="text-xs text-mute">{s.supplier.city}</div>
                      {s.flagReason ? <div className="mt-1 text-xs text-red">{s.flagReason}</div> : null}
                    </td>
                    <td className="px-3 py-3 text-mute">{languageLabel[s.supplier.language]}</td>
                    <td className="px-3 py-3 text-end">
                      <Rs paisa={q?.unitPrice} />
                      {q?.isFinalOffer ? <div className="text-xs text-mute">final</div> : null}
                    </td>
                    <td className="px-3 py-3 text-end text-mute">
                      {q?.deliveryDays != null ? `${q.deliveryDays} days` : "—"}
                      {q?.deliveryCost != null ? (
                        <div className="text-xs">{q.deliveryCost === 0 ? "free" : <Rs paisa={q.deliveryCost} />}</div>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 text-end font-mono">{s.round}</td>
                    <td className="px-3 py-3">
                      <Status status={s.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
        {d.notReplied.length && ["sent", "collecting", "negotiating"].includes(rfq.status) ? (
          <p className="mt-2 text-sm text-mute">Not replied yet: {d.notReplied.map((s) => s.name).join(", ")}</p>
        ) : null}
      </Section>

      {rfq.orders.length ? (
        <Section title="Purchase order">
          {rfq.orders.map((o) => (
            <Card key={o.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono font-semibold">PO-{o.number}</p>
                <p className="text-sm text-mute">
                  {o.quantity} pcs × <Rs paisa={o.unitPrice} /> + delivery <Rs paisa={o.deliveryCost} /> = <Rs paisa={o.total} />
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Status status={o.status} />
                <Link href="/supply/orders" className="text-sm underline">
                  Orders
                </Link>
              </div>
            </Card>
          ))}
        </Section>
      ) : null}

      <div className="grid gap-x-8 lg:grid-cols-2">
        <Section title="WhatsApp conversations">
          <div className="flex flex-col gap-4">
            {rfq.suppliers.map((s) => {
              const thread = [
                ...outbound
                  .filter((m) => m.toPhone === s.supplier.phone)
                  .map((m) => ({ id: m.id, at: m.createdAt, mine: true, text: m.text, note: m.status === "sent" ? null : m.status })),
                ...inbound
                  .filter((m) => m.fromPhone === s.supplier.phone)
                  .map((m) => ({ id: m.id, at: m.receivedAt, mine: false, text: m.text, note: null as string | null })),
              ].sort((a, b) => a.at.getTime() - b.at.getTime());
              if (!thread.length) return null;
              return (
                <Card key={s.id} padding="sm">
                  <p className="mb-2 text-sm font-semibold">{s.supplier.name}</p>
                  <ol className="flex flex-col gap-2">
                    {thread.map((m) => (
                      <li key={m.id} className={cx("max-w-[85%] rounded-card px-3 py-2 text-sm", m.mine ? "self-end bg-green-soft" : "self-start bg-sand")}>
                        <Said text={m.text} />
                        <span className="mt-1 block text-end text-2xs text-mute">
                          {when(m.at)}
                          {m.note ? ` · ${m.note}` : ""}
                        </span>
                      </li>
                    ))}
                  </ol>
                </Card>
              );
            })}
            {outbound.length === 0 ? <p className="text-sm text-mute">Nothing sent yet. Messages go out after the owner approves.</p> : null}
          </div>

          {canSimulate ? (
            <Card variant="highlight" className="mt-4">
              <p className="font-semibold">Simulate a supplier reply</p>
              <p className="mt-1 text-sm">
                {simulate ? "Simulate mode" : "Demo suppliers"}: type what a supplier would answer on WhatsApp.
              </p>
              <ActionForm action={simulateReplyAction} resetOnSuccess className="mt-3 grid gap-3">
                <input type="hidden" name="id" value={rfq.orders.find((o) => o.status === "sent")?.id ?? rfq.id} />
                <input type="hidden" name="flow" value={rfq.orders.some((o) => o.status === "sent") ? "order" : "rfq"} />
                <FormSelect
                  name="phone"
                  label="Supplier"
                  options={simulatable.map((s) => ({ value: s.supplier.phone, label: s.supplier.name }))}
                />
                <FormField name="text" label="Reply" placeholder="bhai 790 final hai, 3 din mein delivery" required />
                <div>
                  <SubmitButton size="sm">Send as supplier</SubmitButton>
                </div>
              </ActionForm>
            </Card>
          ) : null}
        </Section>

        <Section title="Timeline">
          <ol className="relative flex flex-col gap-3 border-s border-line ps-4">
            {[...d.events].reverse().map((e) => (
              <li key={e.id} className="text-sm">
                <span className="absolute -start-1 mt-1.5 size-2 rounded-full bg-mute" aria-hidden />
                <p>{e.message}</p>
                <p className="text-xs text-mute">
                  {when(e.createdAt)} · {e.source}
                </p>
              </li>
            ))}
          </ol>
        </Section>
      </div>

      {canCancel ? (
        <Section title="Cancel this RFQ">
          <ActionForm action={cancelRfqAction} confirm="Cancel this RFQ? Suppliers already asked are not messaged again." className="flex max-w-xl flex-wrap items-end gap-3">
            <input type="hidden" name="id" value={rfq.id} />
            <FormField name="reason" label="Reason" placeholder="Bought elsewhere" className="min-w-60 flex-1" required minLength={2} />
            <SubmitButton variant="secondary">Cancel RFQ</SubmitButton>
          </ActionForm>
        </Section>
      ) : rfq.cancelReason ? (
        <p className="mt-8 text-sm text-mute">Cancelled: {rfq.cancelReason}</p>
      ) : null}
    </>
  );
}
