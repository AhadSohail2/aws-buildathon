/**
 * Plays the four demo suppliers (and the owner's WhatsApp taps) against a
 * running Supply Chain app, through the same HTTP endpoints the WhatsApp
 * gateway and the Store use. Load the demo first (pnpm seed:demo).
 *
 *   SUPPLY_API_KEY=ck_live_... pnpm --filter @crackastore/supply-chain simulate            # full demo
 *   SUPPLY_API_KEY=ck_live_... pnpm --filter @crackastore/supply-chain simulate -- --replies-only --rfq <id>
 *
 * Full demo: the Store reports low stock → draft RFQ → owner approves on
 * WhatsApp → quotes arrive (Ali Traders quotes fast, Bilal Fabrics
 * negotiates, Karachi Lawn House declines, Madina Cloth House never replies)
 * → quoting closes → comparison → order prepared → owner approves →
 * supplier confirms.
 *
 * Env: SUPPLY_APP_URL (default SUPPLY_CHAIN_APP_URL or http://localhost:3002),
 * INTERNAL_API_SECRET (shared with the app), SUPPLY_API_KEY (a merchant key).
 */
import "@crackastore/env/load";
import { DEMO_PRODUCT, DEMO_SUPPLIERS } from "../lib/supply/demo";

const base = (process.env.SUPPLY_APP_URL || process.env.SUPPLY_CHAIN_APP_URL || "http://localhost:3002").replace(/\/$/, "");
const secret = process.env.INTERNAL_API_SECRET ?? "";
const apiKey = process.env.SUPPLY_API_KEY ?? "";
const flag = (n: string) => process.argv.includes(`--${n}`);
const opt = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

const started = Date.now();
const t = () => `${((Date.now() - started) / 1000).toFixed(1).padStart(5)}s`;
const log = (msg: string) => console.log(`[${t()}] ${msg}`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call<T = Record<string, unknown>>(method: string, path: string, body?: unknown, auth: "key" | "secret" = "key"): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (auth === "key") headers.authorization = `Bearer ${apiKey}`;
  else headers["x-gateway-secret"] = secret;
  const res = await fetch(`${base}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${data.error ?? ""}`);
  return data;
}

const phone = (key: string) => DEMO_SUPPLIERS.find((s) => s.key === key)!.phone;
let msgN = 0;

async function supplierSays(merchantId: string, key: string, text: string, flow: "rfq" | "negotiate" | "order", refId: string) {
  const name = DEMO_SUPPLIERS.find((s) => s.key === key)!.name;
  log(`${name}: "${text}"`);
  await call(
    "POST",
    "/api/supply/inbound",
    {
      merchantId,
      from: phone(key).replace("+", ""),
      text,
      messageId: `sim-${started}-${++msgN}`,
      context: { app: "supply", flow, refId },
      receivedAt: new Date().toISOString(),
    },
    "secret",
  );
}

type Rfq = {
  rfq: { id: string; number: string; status: string; deadline: string | null };
  suppliers: { name: string; status: string }[];
  approvals: { id: string; type: string; status: string }[];
  quotes: { supplierName?: string; unitPrice: number | null; status: string }[];
};

async function waitFor(rfqId: string, done: (r: Rfq) => boolean, what: string, timeoutMs = 20_000): Promise<Rfq> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const r = await call<Rfq>("GET", `/api/supply/rfqs/${rfqId}`);
    if (done(r)) return r;
    if (Date.now() > until) throw new Error(`Timed out waiting for ${what} (RFQ is ${r.rfq.status})`);
    await sleep(700);
  }
}

const supplierStatus = (r: Rfq, name: string) => r.suppliers.find((s) => s.name === name)?.status;

async function ownerTaps(merchantId: string, approvalId: string, what: string) {
  log(`Owner taps Approve on WhatsApp (${what})`);
  await call("POST", `/api/supply/approvals/${approvalId}/decide`, { decision: "approve", merchantId, decidedBy: "Owner (WhatsApp)" }, "secret");
}

async function replies(merchantId: string, rfqId: string) {
  await sleep(1500);
  await supplierSays(merchantId, "quick", "bhai 790 final hai, 3 din mein delivery, delivery 1000", "rfq", rfqId);
  await sleep(1500);
  await supplierSays(merchantId, "negotiates", "850 ka rate hai, 5 din mein delivery, delivery free", "rfq", rfqId);
  const r = await waitFor(rfqId, (x) => supplierStatus(x, "Bilal Fabrics") === "negotiating", "the counter-offer to Bilal Fabrics");
  log(`App counter-offered Bilal Fabrics (RFQ ${r.rfq.status})`);
  await sleep(1500);
  await supplierSays(merchantId, "declines", "Sorry, lawn is out of stock this season", "rfq", rfqId);
  await sleep(1500);
  await supplierSays(merchantId, "negotiates", "bhai 770 last hai, is se kam nahi", "negotiate", rfqId);
  await waitFor(rfqId, (x) => supplierStatus(x, "Bilal Fabrics") === "final", "Bilal Fabrics' final price");
  log("Madina Cloth House does not reply.");
}

async function main() {
  if (!secret) throw new Error("Set INTERNAL_API_SECRET (the same value the app uses)");
  if (!apiKey) throw new Error("Set SUPPLY_API_KEY (create one at /settings/api-keys, or pnpm seed:demo -- --api-key)");
  const { merchantId } = await call<{ merchantId: string }>("GET", "/api/supply/me");
  log(`Merchant ${merchantId} at ${base}`);

  if (flag("replies-only")) {
    const rfqId = opt("rfq");
    if (!rfqId) throw new Error("--replies-only needs --rfq <id>");
    await replies(merchantId, rfqId);
    return;
  }

  // 1. The Store reports low stock.
  const { products } = await call<{ products: { id: string; sku: string | null }[] }>("GET", "/api/supply/products");
  const product = products.find((p) => p.sku === DEMO_PRODUCT.sku);
  if (!product) throw new Error("Demo product missing; run pnpm seed:demo first");
  log(`Store: "${DEMO_PRODUCT.name}, ${DEMO_PRODUCT.variant}" is down to 3 (alert at 10)`);
  const low = await call<{ created: boolean; rfqId?: string; reason?: string }>(
    "POST",
    "/api/supply/events/stock-low",
    { merchantId, productId: product.id, currentStock: 3, threshold: 10 },
    "secret",
  );
  if (!low.rfqId) throw new Error(`No RFQ drafted (${low.reason})`);
  const rfqId = low.rfqId;
  let r = await call<Rfq>("GET", `/api/supply/rfqs/${rfqId}`);
  log(`${low.created ? "Drafted" : "Already open:"} ${r.rfq.number} (${r.rfq.status}); nothing sent yet`);

  // 2. Owner approves sending it.
  const sendApproval = r.approvals.find((a) => a.type === "send_rfq" && a.status === "pending");
  if (sendApproval) await ownerTaps(merchantId, sendApproval.id, `send ${r.rfq.number} to ${r.suppliers.length} suppliers`);
  r = await waitFor(rfqId, (x) => x.rfq.status !== "awaiting_approval", "the RFQ to be sent");
  log(`${r.rfq.number} sent to ${r.suppliers.length} suppliers; quoting closes at ${r.rfq.deadline?.slice(11, 19)} UTC`);

  // 3. Suppliers reply.
  await replies(merchantId, rfqId);

  // 4. Quoting closes at the deadline (the cron route also does this).
  const deadline = r.rfq.deadline ? new Date(r.rfq.deadline).getTime() : Date.now();
  const wait = deadline - Date.now();
  if (wait > 0) {
    log(`Waiting ${Math.ceil(wait / 1000)}s for quoting to close…`);
    await sleep(wait + 500);
  }
  r = await waitFor(rfqId, (x) => x.rfq.status === "ready_for_decision", "quoting to close", 15_000);
  log(`${r.rfq.number} is ready: ${r.suppliers.map((s) => `${s.name} ${s.status}`).join(", ")}`);

  // 5. Compare and prepare the order (what an agent would do over MCP).
  const { comparison } = await call<{ comparison: { recommendation: string; recommendedQuoteId: string | null } }>(
    "GET",
    `/api/supply/rfqs/${rfqId}/compare`,
  );
  log(comparison.recommendation);
  if (!comparison.recommendedQuoteId) throw new Error("No recommendation");
  const { order, approval } = await call<{ order: { id: string; number: string; total: number }; approval: { id: string } }>(
    "POST",
    `/api/supply/rfqs/${rfqId}/decide`,
    { quoteId: comparison.recommendedQuoteId },
  );
  log(`Prepared ${order.number}, total Rs ${order.total.toLocaleString("en-PK")}; waiting for the owner`);

  // 6. Owner approves; the supplier confirms.
  await ownerTaps(merchantId, approval.id, `place ${order.number}`);
  await sleep(1500);
  await supplierSays(merchantId, "negotiates", "Ji theek hai, order confirm. 5 din mein pohanch jayega", "order", order.id);
  const until = Date.now() + 15_000;
  for (;;) {
    const { orders } = await call<{ orders: { id: string; status: string }[] }>("GET", "/api/supply/purchase-orders");
    const o = orders.find((x) => x.id === order.id);
    if (o?.status === "confirmed_by_supplier") break;
    if (Date.now() > until) throw new Error(`Order not confirmed (${o?.status})`);
    await sleep(700);
  }
  log(`${order.number} confirmed by the supplier. Demo done in ${t().trim()}.`);
}

main().catch((e) => {
  console.error(`[${t()}] ${e instanceof Error ? e.message : e}`);
  process.exit(1);
});
