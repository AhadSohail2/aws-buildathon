/**
 * End-to-end: merchant adds a Returns page linked in the footer; it shows on
 * the store, and HTML typed into the content is shown as text, not run.
 */
import { chromium } from "playwright-core";
import { merchantContext } from "./login.mjs";

const BASE = process.env.E2E_BASE ?? "http://localhost:3000";
const STORE = process.env.E2E_STORE ?? "http://noortextiles.localhost:3000";
const exe = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const run = Date.now().toString(36);

const browser = await chromium.launch({ executablePath: exe, headless: true });
const fail = async (msg, page) => {
  if (page) await page.screenshot({ path: "e2e/failure.png", fullPage: true });
  console.error("E2E FAILED:", msg);
  await browser.close();
  process.exit(1);
};

const page = await (await merchantContext(browser, { viewport: { width: 1440, height: 1000 } })).newPage();

const title = `Returns ${run}`;
await page.goto(`${BASE}/admin/storefront/pages/new`);
await page.waitForLoadState("networkidle");
await page.getByLabel("Title").fill(title);
await page.locator("#page-body").fill("## Easy returns\n\nReturn within **7 days**.\n\n- Unworn\n- With tags\n\n<script>window.__pwned=1</script> [bad](javascript:alert(1))");
await page.getByRole("radio", { name: "Footer" }).click();
await page.getByRole("button", { name: "Save page" }).click();
await page.waitForURL(/\/admin\/storefront$/, { timeout: 15000 }).catch(() => fail("save did not redirect", page));
await page.getByRole("link", { name: new RegExp(`^${title}`) }).waitFor().catch(() => fail("page not listed", page));

const shop = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
// The cached home page regenerates on the next request after a change.
const footerLink = shop.getByRole("contentinfo").getByRole("link", { name: title });
let found = false;
for (let i = 0; i < 10 && !found; i++) {
  await shop.goto(STORE);
  found = await footerLink.isVisible();
  if (!found) await shop.waitForTimeout(500);
}
if (!found) await fail("footer link missing on store home", shop);
await footerLink.click();
await shop.getByRole("heading", { name: "Easy returns" }).waitFor({ timeout: 10000 }).catch(() => fail("page content missing", shop));
const pwned = await shop.evaluate(() => window.__pwned);
if (pwned) await fail("script in page content executed", shop);
if (!(await shop.getByText("<script>window.__pwned=1</script>").isVisible())) await fail("HTML not shown as text", shop);
if (await shop.locator('a[href^="javascript:"]').count()) await fail("javascript: link rendered", shop);
console.log(`Pages: "${title}" live in the footer; HTML shown as text, unsafe link dropped.`);

// Clean up: delete the page so runs don't pile up in the demo store's footer.
await page.goto(`${BASE}/admin/storefront`);
await page.getByRole("link", { name: `Settings for ${title}` }).click();
await page.getByRole("button", { name: "Delete page" }).click();
await page.getByRole("button", { name: "Yes, delete" }).click();
await page.waitForURL(/\/admin\/storefront$/, { timeout: 15000 }).catch(() => fail("page not deleted", page));
console.log("E2E OK");
await browser.close();
