/**
 * Brief, step 8 done-check: a new merchant goes from sign-up to a live
 * store with a courier connected, unassisted.
 * Run against a running server:  node e2e/onboarding.e2e.mjs
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const MAIL_DIR = process.env.DEV_MAIL_DIR ?? path.resolve(import.meta.dirname, "../.dev-mail");

/** Poll the dev mailbox for the newest email to `to` and return its link. */
async function confirmationLink(to) {
  const safeTo = to.replace(/[^a-z0-9@.+-]/gi, "_");
  for (let i = 0; i < 30; i++) {
    const files = (await readdir(MAIL_DIR).catch(() => [])).filter((f) => f.endsWith(`-${safeTo}.json`)).sort();
    if (files.length) {
      const mail = JSON.parse(await readFile(path.join(MAIL_DIR, files.at(-1)), "utf8"));
      const url = mail.text.match(/https?:\/\/\S+/)?.[0];
      if (url) return url;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no confirmation email for ${to} in ${MAIL_DIR}`);
}

const BASE = process.env.E2E_BASE ?? "http://localhost:3000";
const exe = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const run = Date.now().toString(36);
const slug = `e2e${run}`;

const browser = await chromium.launch({ executablePath: exe, headless: true });
const fail = async (msg, page) => {
  if (page) await page.screenshot({ path: "e2e/failure.png", fullPage: true });
  console.error("E2E FAILED:", msg);
  await browser.close();
  process.exit(1);
};

const t0 = Date.now();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto(`${BASE}/signup`);
await page.waitForLoadState("networkidle");
const email = `sara+${run}@example.com`;
await page.getByLabel("Your name").fill("Sara Merchant");
await page.getByLabel("Email").fill(email);
await page.getByLabel("Password", { exact: true }).fill("a-strong-password-1");
await page.getByLabel("Confirm password", { exact: true }).fill("a-strong-password-1");
await page.getByRole("checkbox").check();
await page.getByRole("button", { name: "Create account" }).click();
await page.getByRole("heading", { name: "Check your inbox" }).waitFor({ timeout: 15000 }).catch(() => fail("sign-up did not ask to confirm email", page));

// No session until the email is confirmed.
await page.goto(`${BASE}/start`);
await page.waitForURL(/\/login/, { timeout: 15000 }).catch(() => fail("unconfirmed user reached /start", page));

// Open the confirmation link from the dev mailbox (apps/web/.dev-mail).
const link = await confirmationLink(email).catch((e) => fail(e.message, page));
await page.goto(link);
await page.waitForURL(/\/start/, { timeout: 15000 }).catch(() => fail("confirmation link did not reach /start", page));

await page.waitForLoadState("networkidle");
await page.getByLabel("Store name").fill(`Sara Crafts ${run}`);
await page.getByLabel("Store address").fill(slug);
await page.getByRole("button", { name: "Create store" }).click();
await page.waitForURL(/\/admin\/get-started/, { timeout: 15000 }).catch(() => fail("store creation did not open onboarding", page));
await page.getByRole("heading", { name: `Let’s get Sara Crafts ${run} live.` }).waitFor().catch(() => fail("onboarding heading missing", page));

// Connect PostEx from the checklist.
await page.getByRole("listitem").filter({ hasText: "Connect your couriers" }).getByRole("link", { name: /Start|Connect/ }).first().click();
await page.waitForURL(/\/admin\/settings\/delivery/);
await page.waitForLoadState("networkidle");
const postex = page.locator("form").filter({ hasText: "Connect PostEx" });
await postex.getByLabel("API token (key)").fill("postex-sandbox-key-9f3a");
await postex.getByLabel("Pickup address").fill("Sara Crafts, Lahore");
await postex.getByRole("button", { name: "Connect PostEx" }).click();
await page.locator('input[value="••••••••••••9f3a"]').waitFor({ timeout: 15000 }).catch(() => fail("courier did not connect", page));

await page.goto(`${BASE}/admin/get-started`);
await page.getByText("Connected").first().waitFor().catch(() => fail("onboarding doesn't show the courier", page));

// The store is live on its own subdomain.
const shop = await (await browser.newContext()).newPage();
await shop.goto(`http://${slug}.localhost:3000/`);
await shop.getByRole("heading", { name: `Welcome to Sara Crafts ${run}.` }).waitFor({ timeout: 10000 }).catch(() => fail("new store not live", shop));

const minutes = ((Date.now() - t0) / 60000).toFixed(2);
console.log(`Onboarding: signed up, created ${slug}.localhost, connected PostEx and store is live in ${minutes} min of clicks.`);
console.log("E2E OK");
await browser.close();
