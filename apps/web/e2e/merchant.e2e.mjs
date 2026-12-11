/**
 * End-to-end: merchant books parcels from Dispatch, and an editor change
 * reaches the live storefront after Publish (no redeploy).
 * Run against a running server:  node e2e/merchant.e2e.mjs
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

const ctx = await merchantContext(browser, { viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();

// Dispatch: book the pre-selected parcels.
await page.goto(`${BASE}/admin/dispatch`);
const bookBtn = page.getByRole("button", { name: /^Book \d+ parcels$/ });
await bookBtn.waitFor();
const label = await bookBtn.textContent();
const count = Number(label?.match(/\d+/)?.[0] ?? 0);
if (count > 0) {
  await bookBtn.click();
  await page.getByText(/^Booked \d+/).waitFor({ timeout: 15000 }).catch(() => fail("booking did not confirm", page));
  console.log(`Dispatch: ${await page.getByText(/^Booked \d+/).first().textContent()}`);
} else {
  console.log("Dispatch: nothing selected to book (already booked in an earlier run).");
}

// Editor: change the hero headline and publish.
const headline = `Fresh shawls ${Date.now().toString(36)}`;
await page.goto(`${BASE}/admin/storefront/home`);
const field = page.getByLabel("Headline");
await field.waitFor();
const original = await field.inputValue();
// Typing before the editor hydrates is lost; retry until the text sticks.
const setHeadline = async (text) => {
  for (let i = 0; i < 20 && (await field.inputValue()) !== text; i++) {
    await field.fill(text);
    await page.waitForTimeout(300);
  }
  if ((await field.inputValue()) !== text) await fail("could not type the headline", page);
};
await setHeadline(headline);
await page.getByText(/^Saved \d/).waitFor({ timeout: 10000 }).catch(() => fail("draft did not autosave", page));
const t0 = Date.now();
await page.getByRole("button", { name: "Publish" }).click();
await page.getByRole("button", { name: "Published" }).waitFor({ timeout: 10000 }).catch(() => fail("publish did not complete", page));

const shop = await ctx.newPage();
let live = false;
for (let i = 0; i < 10 && !live; i++) {
  await shop.goto(STORE);
  live = await shop.getByRole("heading", { name: headline }).isVisible();
  if (!live) await shop.waitForTimeout(500);
}
if (!live) await fail("published headline not on the live store", shop);
console.log(`Editor: published headline live on the storefront ${Date.now() - t0} ms after Publish.`);

// Put the demo store's headline back.
await setHeadline(original);
await page.getByText(/^Saved \d/).waitFor({ timeout: 10000 }).catch(() => fail("restored draft did not autosave", page));
await page.getByRole("button", { name: "Publish" }).click();
await page.getByRole("button", { name: "Published" }).waitFor({ timeout: 10000 }).catch(() => fail("restoring the headline did not publish", page));
console.log("E2E OK");
await browser.close();
