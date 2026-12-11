import { Card, EmptyState, PageHeader, Pill } from "@crackastore/ui";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Section, Status } from "@/components/bits";
import { PageFallback } from "@/components/page-fallback";
import { dashboardCtx, when } from "@/lib/dashboard";
import { listApprovals } from "@/lib/supply/approvals";
import { db } from "@/lib/supply/context";
import { decideAction } from "@/app/supply-actions";

export const metadata = { title: "Approvals" };

export default function ApprovalsPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Approvals />
    </Suspense>
  );
}

async function Approvals() {
  const ctx = await dashboardCtx("/supply/approvals");
  const approvals = await listApprovals(ctx);
  // Link each approval to its RFQ (orders point at their RFQ).
  const orderIds = approvals.filter((a) => a.type === "place_order").map((a) => a.refId);
  const orders = orderIds.length
    ? await db(ctx, (tx) => tx.purchaseOrder.findMany({ where: { id: { in: orderIds } }, select: { id: true, rfqId: true } }))
    : [];
  const rfqOf = (a: { type: string; refId: string }) => (a.type === "send_rfq" ? a.refId : orders.find((o) => o.id === a.refId)?.rfqId);
  const pending = approvals.filter((a) => a.status === "pending");
  const decided = approvals.filter((a) => a.status !== "pending");
  const canDecide = ctx.role === "owner";

  return (
    <>
      <PageHeader eyebrow="Owner decisions" title="Approvals">
        <Pill tone={pending.length ? "gold" : "neutral"}>{pending.length} waiting</Pill>
      </PageHeader>
      <p className="mt-3 max-w-2xl text-sm text-mute">
        Nothing goes to a supplier until you approve it here or by tapping Approve on WhatsApp. Agents and other apps can only
        prepare drafts.
      </p>
      {!canDecide ? (
        <Card variant="warning" className="mt-4 text-sm">
          Only the store owner can approve or reject. You can see what is waiting.
        </Card>
      ) : null}

      <Section title="Waiting for you">
        {pending.length === 0 ? (
          <EmptyState title="All clear">New RFQs and orders that need your OK show up here.</EmptyState>
        ) : (
          <ul className="grid gap-3">
            {pending.map((a) => (
              <li key={a.id}>
                <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-label text-mute uppercase">
                      {a.type === "send_rfq" ? "Send RFQ to suppliers" : "Place order"} · {a.requestedBy} · {when(a.createdAt)}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">{a.summary}</p>
                    {rfqOf(a) ? (
                      <Link href={`/supply/rfqs/${rfqOf(a)}`} className="mt-1 inline-block text-sm underline">
                        View RFQ
                      </Link>
                    ) : null}
                  </div>
                  {canDecide ? (
                    <ActionForm action={decideAction} className="flex shrink-0 flex-wrap gap-2">
                      <input type="hidden" name="id" value={a.id} />
                      <SubmitButton name="decision" value="approve" variant="gold">
                        Approve
                      </SubmitButton>
                      <SubmitButton name="decision" value="reject" variant="secondary">
                        Reject
                      </SubmitButton>
                    </ActionForm>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="History">
        {decided.length === 0 ? (
          <p className="text-sm text-mute">No decisions yet.</p>
        ) : (
          <ul className="divide-y divide-line rounded-card border border-line bg-card">
            {decided.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span className="min-w-0 flex-1 truncate">{a.summary.split("\n")[0]}</span>
                <span className="flex items-center gap-2 text-mute">
                  {a.decidedBy ?? ""} · {when(a.decidedAt)} <Status status={a.status} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
