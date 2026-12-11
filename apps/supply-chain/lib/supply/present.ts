/**
 * What the REST API and MCP tools return: prices in rupees (inputs are in
 * rupees too), dates as ISO strings, no internal columns.
 */
import type { Comparison } from "./compare";

const rs = (p: number | null | undefined) => (p == null ? null : p / 100);
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

type SupplierLike = {
  id: string;
  name: string;
  phone: string;
  city: string;
  categories: string[];
  language: string;
  notes: string;
  isDemo: boolean;
  products?: { productId: string; lastPrice: number | null; minOrderQty: number | null; leadTimeDays: number | null; product?: { name: string; variant: string } }[];
};

export function presentSupplier(s: SupplierLike) {
  return {
    id: s.id,
    name: s.name,
    phone: s.phone,
    city: s.city,
    categories: s.categories,
    language: s.language,
    notes: s.notes,
    isDemo: s.isDemo,
    products: s.products?.map((p) => ({
      productId: p.productId,
      name: p.product ? [p.product.name, p.product.variant].filter(Boolean).join(", ") : undefined,
      lastPrice: rs(p.lastPrice),
      minOrderQty: p.minOrderQty,
      leadTimeDays: p.leadTimeDays,
    })),
  };
}

export function presentProduct(p: {
  id: string;
  name: string;
  variant: string;
  sku: string | null;
  stock: number;
  lowStockAt: number;
  reorderQty: number | null;
  targetPrice: number | null;
  maxPrice: number | null;
  storeProductId: string | null;
  isDemo: boolean;
}) {
  return {
    id: p.id,
    name: p.name,
    variant: p.variant,
    sku: p.sku,
    stock: p.stock,
    lowStockAt: p.lowStockAt,
    isLow: p.stock <= p.lowStockAt,
    reorderQty: p.reorderQty,
    targetPrice: rs(p.targetPrice),
    maxPrice: rs(p.maxPrice),
    storeProductId: p.storeProductId,
    isDemo: p.isDemo,
  };
}

export function presentQuote(q: {
  id: string;
  supplierId: string;
  round: number;
  unitPrice: number | null;
  quantity: number | null;
  deliveryDays: number | null;
  deliveryCost: number | null;
  paymentTerms: string | null;
  isFinalOffer: boolean;
  rawMessage: string;
  parsedConfidence: number;
  status: string;
  createdAt: Date;
  supplier?: { name: string };
}) {
  return {
    id: q.id,
    supplierId: q.supplierId,
    supplierName: q.supplier?.name,
    round: q.round,
    unitPrice: rs(q.unitPrice),
    quantity: q.quantity,
    deliveryDays: q.deliveryDays,
    deliveryCost: rs(q.deliveryCost),
    paymentTerms: q.paymentTerms,
    isFinalOffer: q.isFinalOffer,
    rawMessage: q.rawMessage,
    confidence: q.parsedConfidence,
    status: q.status,
    receivedAt: iso(q.createdAt),
  };
}

export function presentComparison(c: Comparison) {
  return {
    recommendation: c.recommendation,
    recommendedSupplierId: c.recommendedSupplierId,
    recommendedQuoteId: c.recommendedQuoteId,
    rows: c.rows.map((r) => ({
      ...r,
      unitPrice: rs(r.unitPrice),
      deliveryCost: rs(r.deliveryCost),
      landedTotal: rs(r.landedTotal),
    })),
  };
}

type RfqLike = {
  id: string;
  number: number;
  status: string;
  productId: string;
  variant: string;
  quantity: number;
  neededBy: Date;
  targetPrice: number;
  maxPrice: number;
  maxRounds: number;
  deadline: Date | null;
  deliveryCity: string;
  createdBy: string;
  sentAt: Date | null;
  cancelReason: string | null;
  isDemo: boolean;
  createdAt: Date;
  product?: { name: string; variant: string };
};

export function presentRfq(r: RfqLike) {
  return {
    id: r.id,
    number: `RFQ-${r.number}`,
    status: r.status,
    productId: r.productId,
    product: r.product ? [r.product.name, r.variant || r.product.variant].filter(Boolean).join(", ") : undefined,
    variant: r.variant,
    quantity: r.quantity,
    neededBy: iso(r.neededBy),
    targetPrice: rs(r.targetPrice),
    maxPrice: rs(r.maxPrice),
    maxRounds: r.maxRounds,
    deadline: iso(r.deadline),
    deliveryCity: r.deliveryCity,
    createdBy: r.createdBy,
    sentAt: iso(r.sentAt),
    cancelReason: r.cancelReason,
    isDemo: r.isDemo,
    createdAt: iso(r.createdAt),
  };
}

export function presentOrder(o: {
  id: string;
  number: number;
  status: string;
  rfqId: string;
  supplierId: string;
  quoteId: string;
  unitPrice: number;
  quantity: number;
  deliveryCost: number;
  total: number;
  approvedBy: string | null;
  approvedAt: Date | null;
  sentAt: Date | null;
  confirmedAt: Date | null;
  shippedAt: Date | null;
  receivedAt: Date | null;
  createdAt: Date;
  supplier?: { name: string };
  rfq?: { number: number; product?: { name: string } };
}) {
  return {
    id: o.id,
    number: `PO-${o.number}`,
    status: o.status,
    rfqId: o.rfqId,
    rfqNumber: o.rfq ? `RFQ-${o.rfq.number}` : undefined,
    product: o.rfq?.product?.name,
    supplierId: o.supplierId,
    supplierName: o.supplier?.name,
    quoteId: o.quoteId,
    unitPrice: rs(o.unitPrice),
    quantity: o.quantity,
    deliveryCost: rs(o.deliveryCost),
    total: rs(o.total),
    approvedBy: o.approvedBy,
    approvedAt: iso(o.approvedAt),
    sentAt: iso(o.sentAt),
    confirmedAt: iso(o.confirmedAt),
    shippedAt: iso(o.shippedAt),
    receivedAt: iso(o.receivedAt),
    createdAt: iso(o.createdAt),
  };
}

export function presentApproval(a: {
  id: string;
  type: string;
  refId: string;
  summary: string;
  status: string;
  requestedBy: string;
  decidedBy: string | null;
  decidedAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: a.id,
    type: a.type,
    refId: a.refId,
    summary: a.summary,
    status: a.status,
    requestedBy: a.requestedBy,
    decidedBy: a.decidedBy,
    decidedAt: iso(a.decidedAt),
    createdAt: iso(a.createdAt),
  };
}

export function presentEvent(e: { kind: string; source: string; message: string; createdAt: Date; supplierId: string | null }) {
  return { at: iso(e.createdAt), kind: e.kind, source: e.source, message: e.message, supplierId: e.supplierId };
}
