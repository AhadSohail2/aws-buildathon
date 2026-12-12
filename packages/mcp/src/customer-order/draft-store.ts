import {
  withTenant,
  type ConfirmationLanguage,
  type CustomerOrderDraft,
  type CustomerOrderDraftPhase,
  type CustomerOrderPendingSlot,
  type Tx,
} from "@crackastore/db";
import { fromJson, toJson } from "@crackastore/store";
import { DRAFT_TTL_MS, emptyDraft, type DraftLine, type DraftState } from "./types";

type LinesEnvelope = {
  items: DraftLine[];
  pendingVariant?: string | null;
  reuseAsked?: boolean;
  orderNumber?: number | null;
  statusShownCount?: number;
  awaitingOwnerOffer?: boolean;
};

function readLines(value: unknown): DraftLine[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((l): l is DraftLine => Boolean(l && typeof l.productId === "string" && Number.isInteger(l.qty)))
    .map((l) => ({
      productId: l.productId,
      variant: String(l.variant ?? ""),
      qty: l.qty,
    }));
}

function parseLinesColumn(value: unknown): LinesEnvelope {
  const raw = fromJson<unknown>(value);
  if (Array.isArray(raw)) {
    return { items: readLines(raw), pendingVariant: null, reuseAsked: false, orderNumber: null };
  }
  if (raw && typeof raw === "object" && Array.isArray((raw as LinesEnvelope).items)) {
    const env = raw as LinesEnvelope;
    return {
      items: readLines(env.items),
      pendingVariant: env.pendingVariant ?? null,
      reuseAsked: Boolean(env.reuseAsked),
      orderNumber: env.orderNumber ?? null,
      statusShownCount: env.statusShownCount ?? 0,
      awaitingOwnerOffer: Boolean(env.awaitingOwnerOffer),
    };
  }
  return {
    items: [],
    pendingVariant: null,
    reuseAsked: false,
    orderNumber: null,
    statusShownCount: 0,
    awaitingOwnerOffer: false,
  };
}

export function draftFromRow(row: CustomerOrderDraft): DraftState {
  const env = parseLinesColumn(row.lines);
  return {
    phase: row.phase,
    language: row.language,
    lines: env.items,
    pendingProductId: row.pendingProductId,
    pendingVariant: env.pendingVariant ?? null,
    customerName: row.customerName,
    cityInput: row.cityInput,
    cityMatch: row.cityMatch,
    address: row.address,
    pendingSlot: row.pendingSlot,
    orderId: row.orderId,
    orderNumber: env.orderNumber ?? null,
    reuseAsked: Boolean(env.reuseAsked),
    statusShownCount: env.statusShownCount ?? 0,
    awaitingOwnerOffer: Boolean(env.awaitingOwnerOffer),
  };
}

function linesToJson(draft: DraftState) {
  const envelope: LinesEnvelope = {
    items: draft.lines,
    pendingVariant: draft.pendingVariant,
    reuseAsked: draft.reuseAsked,
    orderNumber: draft.orderNumber,
    statusShownCount: draft.statusShownCount,
    awaitingOwnerOffer: draft.awaitingOwnerOffer,
  };
  return toJson(envelope);
}

export function isDraftStale(updatedAt: Date, now = new Date()): boolean {
  return now.getTime() - updatedAt.getTime() > DRAFT_TTL_MS;
}

export async function loadOrCreateDraft(
  tenantId: string,
  sessionId: string,
): Promise<{ draft: DraftState; rowId: string; staleReset: boolean }> {
  return withTenant(tenantId, async (tx) => {
    const existing = await tx.customerOrderDraft.findUnique({ where: { sessionId } });
    if (!existing) {
      const created = await tx.customerOrderDraft.create({
        data: {
          tenantId,
          sessionId,
          phase: "collecting",
          pendingSlot: "product",
          lines: toJson({ items: [], reuseAsked: false }),
        },
      });
      return { draft: draftFromRow(created), rowId: created.id, staleReset: false };
    }

    const staleByTime = isDraftStale(existing.updatedAt);
    if ((staleByTime || existing.phase === "cancelled") && existing.phase !== "placed") {
      const reset = await resetDraftTx(tx, existing.id, existing.language);
      return {
        draft: draftFromRow(reset),
        rowId: reset.id,
        staleReset: staleByTime,
      };
    }

    return { draft: draftFromRow(existing), rowId: existing.id, staleReset: false };
  });
}

async function resetDraftTx(
  tx: Tx,
  id: string,
  language: ConfirmationLanguage | null,
): Promise<CustomerOrderDraft> {
  return tx.customerOrderDraft.update({
    where: { id },
    data: {
      phase: "collecting" satisfies CustomerOrderDraftPhase,
      language,
      lines: toJson({ items: [], reuseAsked: false }),
      pendingProductId: null,
      customerName: null,
      cityInput: null,
      cityMatch: null,
      address: null,
      pendingSlot: "product" satisfies CustomerOrderPendingSlot,
      orderId: null,
    },
  });
}

export async function saveDraft(
  tenantId: string,
  rowId: string,
  draft: DraftState,
): Promise<void> {
  await withTenant(tenantId, (tx) =>
    tx.customerOrderDraft.update({
      where: { id: rowId },
      data: {
        phase: draft.phase,
        language: draft.language,
        lines: linesToJson(draft),
        pendingProductId: draft.pendingProductId,
        customerName: draft.customerName,
        cityInput: draft.cityInput,
        cityMatch: draft.cityMatch,
        address: draft.address,
        pendingSlot: draft.pendingSlot,
        orderId: draft.orderId,
      },
    }),
  );
}

export { emptyDraft };
