/**
 * End-to-end: add a product with a photo, see it on the store, then import
 * a 48-row CSV and check stock and prices landed.
 * Run against a running server:  node e2e/catalog.e2e.mjs
 */
import { chromium } from "playwright-core";
import { merchantContext } from "./login.mjs";
import sharp from "sharp";

const BASE = process.env.E2E_BASE ?? "http://localhost:3000";
const STORE = process.env.E2E_STORE ?? "http://noortextiles.localhost:3000";
const exe = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const run = Date.now().toString(36).toUpperCase();

const browser = await chromium.launch({ executablePath: exe, headless: true });
const fail = async (msg, page) => {
  if (page) await page.screenshot({ path: "e2e/failure.png", fullPage: true });
  console.error("E2E FAILED:", msg);
  await browser.close();
  process.exit(1);
};

const page = await (await merchantContext(browser, { viewport: { width: 1440, height: 1000 } })).newPage();

// 1. Add a product with a photo.
const png = await sharp({ create: { width: 900, height: 900, channels: 3, background: "#2D6A6A" } }).png().toBuffer();
const name = `E2E Shawl ${run}`;
await page.goto(`${BASE}/admin/products/new`);
await page.waitForLoadState("networkidle");
await page.getByLabel("Name", { exact: true }).fill(name);
await page.getByLabel("Price", { exact: true }).fill("4,250");
await page.getByLabel("Cost per item").fill("2500");
await page.getByText(/^Margin 41%/).waitFor({ timeout: 5000 }).catch(() => fail("margin not computed", page));
await page.getByLabel("SKU").fill(`E2E-${run}`);
await page.getByLabel("Opening stock").fill("12");
await page.locator('input[type="file"]').setInputFiles({ name: "shawl.png", mimeType: "image/png", buffer: png });
await page.getByRole("radio", { name: "Active" }).click();
await page.getByRole("button", { name: "Save product" }).click();
await page.waitForURL(/\/admin\/products(\?|$)/, { timeout: 20000 }).catch(() => fail("save did not redirect", page));
await page.getByRole("link", { name }).waitFor({ timeout: 10000 }).catch(() => fail("new product not listed", page));

const shop = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
await shop.goto(`${STORE}/products/${slug}`);
await shop.getByRole("heading", { name }).waitFor({ timeout: 10000 }).catch(() => fail("product page missing on store", shop));
const img = shop.locator('img[src^="/media/"]').first();
await img.waitFor({ timeout: 5000 }).catch(() => fail("uploaded image not shown", shop));
const loaded = await img.evaluate((el) => el.complete && el.naturalWidth > 0);
if (!loaded) await fail("image did not load", shop);
console.log(`Product: "${name}" created with a photo and live on the store.`);

// 2. Import a 48-row CSV.
const header = "Title,Variant SKU,Variant Price,Variant Inventory Qty,Status";
const lines = Array.from({ length: 48 }, (_, i) => `"Imported ${run} ${i + 1}",IMP-${run}-${i + 1},"${(1000 + i * 150).toLocaleString("en-US")}",${i * 3},active`);
await page.goto(`${BASE}/admin/products/import`);
// Attach the file only after hydration, or React never sees the change event.
await page.waitForLoadState("networkidle");
await page.locator('input[type="file"]').setInputFiles({ name: "catalog.csv", mimeType: "text/csv", buffer: Buffer.from([header, ...lines].join("\n")) });
await page.getByText("Required fields matched").waitFor({ timeout: 5000 }).catch(() => fail("columns not auto-matched", page));
await page.getByRole("button", { name: "Review 48 rows" }).click();
await page.getByRole("button", { name: "Import 48 products" }).click();
await page.getByText("Import finished").waitFor({ timeout: 30000 }).catch(() => fail("import did not finish", page));
const summary = await page.getByText(/created ·/).textContent();
if (!/48\s*created/.test(summary ?? "")) await fail(`unexpected result: ${summary}`, page);

await page.goto(`${BASE}/admin/products`);
// Search runs on the server: the filtered list is a URL.
await page.goto(`${BASE}/admin/products?q=${encodeURIComponent(`IMP-${run}-48`)}`);
const card = page.locator("article").filter({ hasText: `Imported ${run} 48` });
await card.waitFor({ timeout: 15000 }).catch(() => fail("imported product not found", page));
const cardText = await card.textContent();
if (!cardText?.includes("141 in stock") || !cardText.includes("Rs 8,050")) await fail(`wrong stock/price: ${cardText}`, page);
console.log(`Import: ${summary?.trim()}; IMP-${run}-48 has 141 in stock at Rs 8,050.`);
console.log("E2E OK");
await browser.close();
