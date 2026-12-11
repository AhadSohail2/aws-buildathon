/**
 * End-to-end: a customer places a COD order on a store host, and the
 * merchant sees it in the admin. Uses the installed Chrome (playwright-core).
 * Run against a running server:  node e2e/checkout.e2e.mjs
 */
import { chromium } from "playwright-core";
import { merchantContext } from "./login.mjs";

const BASE = process.env.E2E_BASE ?? "http://localhost:3000";
const STORE = process.env.E2E_STORE ?? "http://noortextiles.localhost:3000";
const exe = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";

const browser = await chromium.launch({ executablePath: exe, headless: true });
const fail = async (msg, page) => {
  if (page) await page.screenshot({ path: "e2e/failure.png", fullPage: true });
  console.error("E2E FAILED:", msg);
  await browser.close();
  process.exit(1);
};

// Customer on a phone.
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
const shop = await phone.newPage();
await shop.goto(`${STORE}/products/kashmiri-wool-shawl`);
await shop.getByRole("button", { name: /Add to cart/ }).click();
await shop.waitForURL(/\/cart$/);
await shop.getByText("Kashmiri Wool Shawl").first().waitFor({ timeout: 10000 }).catch(() => fail("cart is empty after add", shop));
await shop.getByRole("link", { name: "Checkout" }).click();
await shop.waitForURL(/\/checkout$/);
await shop.getByLabel("Phone (rider will call)").fill("300 7654321");
await shop.getByLabel("Full name").fill("E2E Customer");
await shop.getByLabel("City").selectOption("Karachi");
await shop.getByLabel("Full address").fill("House 1, Street 2, Clifton");
const t0 = Date.now();
await shop.getByRole("button", { name: "Place order" }).click();
await shop.waitForURL(/\/orders\//, { timeout: 15000 }).catch(() => fail("no redirect to tracking", shop));
await shop.getByRole("heading", { name: "Order placed." }).waitFor();
const number = (await shop.getByText(/^#\d+ ·/).first().textContent())?.match(/#(\d+)/)?.[1];
if (!number) await fail("order number not shown", shop);

// Merchant sees it.
const desk = await merchantContext(browser, { viewport: { width: 1440, height: 1000 } });
const admin = await desk.newPage();
await admin.goto(`${BASE}/admin/orders`);
const seen = await admin.getByRole("link", { name: `#${number}` }).waitFor({ timeout: 10000 }).then(() => true, () => false);
const ms = Date.now() - t0;
if (!seen) await fail(`order #${number} not in admin`, admin);

console.log(`Checkout: order #${number} placed and visible to the merchant ${ms} ms after Place order.`);

// Merchant confirms and packs it; it then waits in Dispatch.
await admin.goto(`${BASE}/admin/orders/${number}`);
await admin.waitForLoadState("networkidle");
await admin.getByRole("button", { name: "Confirm & mark packed" }).click();
await admin.getByText("Packed · ready to ship").first().waitFor({ timeout: 10000 }).catch(() => fail("order not marked packed", admin));
await admin.goto(`${BASE}/admin/dispatch`);
await admin.getByRole("row").filter({ hasText: `#${number}` }).waitFor({ timeout: 10000 }).catch(() => fail("packed order not in Dispatch", admin));
console.log(`Order flow: #${number} confirmed, packed and waiting in Dispatch.`);
console.log("E2E OK");
await browser.close();
