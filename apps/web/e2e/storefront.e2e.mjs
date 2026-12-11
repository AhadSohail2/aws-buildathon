/**
 * End-to-end: the merchant adds and styles a section in the editor and
 * publishes; shoppers see it on desktop and phone, can browse collections,
 * search and use the mobile menu; the merchant then removes it again.
 */
import { chromium } from "playwright-core";
import { merchantContext } from "./login.mjs";

const BASE = process.env.E2E_BASE ?? "http://localhost:3000";
const STORE = process.env.E2E_STORE ?? "http://noortextiles.localhost:3000";
const exe = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const run = Date.now().toString(36);

const browser = await chromium.launch({ executablePath: exe, headless: true });
const fail = async (msg, page) => {
  if (page) await page.screenshot({ path: "e2e/failure.png" });
  console.error("E2E FAILED:", msg);
  await browser.close();
  process.exit(1);
};
const errors = [];
const watch = (page, label) => {
  page.on("pageerror", (e) => errors.push(`${label}: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`${label}: ${m.text().slice(0, 200)}`));
};

// ---------------------------------------------------------------- editor
const desk = await merchantContext(browser, { viewport: { width: 1440, height: 1000 } });
const editor = await desk.newPage();
watch(editor, "editor");
await editor.goto(`${BASE}/admin/storefront/home`);
await editor.getByLabel("Headline").waitFor().catch(() => fail("editor did not open", editor));

const title = `Questions ${run}`;
await editor.getByRole("button", { name: "Add section" }).click();
await editor.getByRole("button", { name: /^FAQ Questions and answers/ }).click();
const faqTitle = editor.getByRole("complementary", { name: "Section settings" }).getByLabel("Title", { exact: true });
await faqTitle.fill(title);
await editor.getByRole("radio", { name: "Theme" }).click();
await editor.getByRole("radio", { name: /Modern/ }).click();
await editor.getByText(/^Saved \d/).waitFor({ timeout: 10000 }).catch(() => fail("draft did not autosave", editor));
await editor.getByRole("button", { name: "Publish" }).click();
await editor.getByRole("button", { name: "Published" }).waitFor({ timeout: 10000 }).catch(() => fail("publish did not complete", editor));
console.log("Editor: added an FAQ section, switched fonts, published.");

// ---------------------------------------------------------------- shopper, desktop
const shop = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
watch(shop, "desktop");
let live = false;
for (let i = 0; i < 10 && !live; i++) {
  await shop.goto(STORE);
  live = await shop.getByRole("heading", { name: title }).isVisible();
  if (!live) await shop.waitForTimeout(500);
}
if (!live) await fail("published FAQ not on the live store", shop);
const font = await shop.getByRole("heading", { name: title }).evaluate((el) => getComputedStyle(el).fontFamily);
if (!/Space Grotesk/i.test(font)) await fail(`theme font not applied (got ${font})`, shop);

await shop.getByRole("link", { name: "View all" }).first().click();
await shop.waitForURL(/\/collections\//);
await shop.getByRole("heading", { level: 1 }).waitFor();
await shop.getByText(/^\d+ products$/).waitFor({ timeout: 10000 }).catch(() => fail("collection page has no product count", shop));
await shop.getByLabel("Sort by").selectOption("price-asc");
const prices = await shop.locator("main li h2 + p > :first-child").allTextContents();
const nums = prices.map((p) => Number(p.replace(/[^\d]/g, "")));
if (nums.some((n, i) => i && n < nums[i - 1])) await fail("sort by price did not sort", shop);

await shop.goto(`${STORE}/search?q=shawl`);
await shop.getByText(/results for “shawl”/).waitFor({ timeout: 10000 }).catch(() => fail("search shows no results", shop));
console.log("Desktop: FAQ and font live, collection sorts, search finds shawls.");

// ---------------------------------------------------------------- shopper, phone
const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
watch(phone, "phone");
await phone.goto(STORE);
await phone.getByLabel("Menu").click();
await phone.getByRole("link", { name: "Shawls" }).first().waitFor({ timeout: 5000 }).catch(() => fail("mobile menu did not open", phone));
await phone.goto(`${STORE}/products/kashmiri-wool-shawl`);
// Tap the visible size chip (the radio itself is visually hidden), retrying until hydrated.
const sizeLegend = phone.locator("#size-picker legend");
for (let i = 0; i < 10 && !(await sizeLegend.textContent())?.includes("Large"); i++) {
  await phone.locator("#size-picker label").filter({ hasText: "Large" }).click();
  await phone.waitForTimeout(300);
}
if (!(await sizeLegend.textContent())?.includes("Large")) await fail("could not pick a size", phone);
await phone.getByRole("button", { name: /Add to cart/ }).click();
await phone.waitForURL(/\/cart$/, { timeout: 15000 }).catch(() => fail("add to cart did not open the bag", phone));
await phone.getByText(/· Large$/).first().waitFor({ timeout: 10000 }).catch(() => fail("chosen size not in the bag", phone));
const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
if (overflow > 1) await fail(`bag page scrolls sideways by ${overflow}px on a phone`, phone);
console.log("Phone: menu opens, chosen size reaches the bag, no sideways scroll.");

// ---------------------------------------------------------------- clean up
await editor.reload();
await editor.getByLabel("Headline").waitFor();
await editor.getByRole("list", { name: "Sections" }).getByRole("button", { name: new RegExp(title) }).click();
await editor.getByRole("toolbar", { name: "FAQ actions" }).getByRole("button", { name: "Delete FAQ" }).click();
await editor.getByRole("radio", { name: "Theme" }).click();
await editor.getByRole("radio", { name: /Classic/ }).click();
await editor.getByRole("button", { name: "Publish" }).click();
await editor.getByRole("button", { name: "Published" }).waitFor({ timeout: 10000 }).catch(() => fail("clean-up publish failed", editor));

if (errors.length) await fail(`browser errors:\n${errors.join("\n")}`);
console.log("E2E OK");
await browser.close();
