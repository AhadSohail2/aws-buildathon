/**
 * End-to-end: every store page is customizable. The merchant changes the
 * product page template (photos on the right, an FAQ), the collection page
 * template (3 columns, a text section) and builds a content page with
 * sections; each change shows on the live store; then everything is undone.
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
// Next keeps visited pages alive but hidden; always act on the visible editor.
const v = (locator) => locator.filter({ visible: true });

const desk = await merchantContext(browser, { viewport: { width: 1440, height: 1000 } });
const admin = await desk.newPage();
watch(admin, "admin");
const shop = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
watch(shop, "shop");

const settings = () => v(admin.getByRole("complementary", { name: "Section settings" }));
const publish = async (what) => {
  await v(admin.getByRole("button", { name: "Publish", exact: true })).click();
  await v(admin.getByRole("button", { name: "Published" })).waitFor({ timeout: 10000 }).catch(() => fail(`${what}: publish did not complete`, admin));
};
const addSection = async (name) => {
  await v(admin.getByRole("button", { name: "Add section" })).click();
  // Pick from the "Add a section" list, not the page's own section list.
  await v(admin.getByText("Add a section", { exact: true })).locator("xpath=../..").getByRole("button", { name: new RegExp(`^${name}`) }).click();
};
const selectSection = (name) => v(admin.getByRole("list", { name: "Sections" })).getByRole("button", { name: new RegExp(name) }).click();
const deleteSelected = (label) => v(admin.getByRole("toolbar", { name: `${label} actions` })).getByRole("button", { name: `Delete ${label}` }).click();
const liveHas = async (path, heading) => {
  for (let i = 0; i < 20; i++) {
    await shop.goto(`${STORE}${path}`);
    if (await shop.getByRole("heading", { name: heading }).isVisible()) return true;
    await shop.waitForTimeout(500);
  }
  return false;
};

// ---------------------------------------------------------------- product page
await admin.goto(`${BASE}/admin/storefront`);
await admin.getByRole("link", { name: "Customize Product page" }).click();
await admin.waitForURL(/template-product/);
await v(admin.getByRole("list", { name: "Sections" })).waitFor();

const faq = `Product questions ${run}`;
await addSection("FAQ Questions and answers");
await settings().getByLabel("Title", { exact: true }).fill(faq);
await selectSection("Product details");
await settings().getByRole("radio", { name: "Right" }).click();
// The main section can't be deleted or hidden.
if (await v(admin.getByRole("button", { name: "Delete Product details" })).count()) await fail("product details can be deleted", admin);
await publish("product page");

if (!(await liveHas("/products/kashmiri-wool-shawl", faq))) await fail("product page FAQ not live", shop);
const gallery = await shop.getByLabel("Product images").boundingBox();
const title = await shop.getByRole("heading", { level: 1 }).boundingBox();
if (!gallery || !title || gallery.x <= title.x) await fail("photos are not on the right", shop);
console.log("Product page: FAQ added and photos moved right, live on every product.");

// ---------------------------------------------------------------- collection page
await v(admin.getByLabel("Page to edit")).selectOption({ label: "Collection page" });
await admin.waitForURL(/template-collection/);
await v(admin.getByRole("list", { name: "Sections" })).waitFor();
const note = `Collection note ${run}`;
await addSection("Rich text");
await settings().getByLabel("Title", { exact: true }).fill(note);
await selectSection("Product grid");
await settings().getByRole("radio", { name: "3" }).click();
await publish("collection page");

if (!(await liveHas("/collections/all", note))) await fail("collection page section not live", shop);
const cols = await shop.locator("main ul.grid").last().evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
if (cols !== 3) await fail(`collection grid has ${cols} columns, expected 3`, shop);
console.log("Collection page: text section added, grid at 3 columns.");

// ---------------------------------------------------------------- content page
const pageTitle = `Story ${run}`;
await admin.goto(`${BASE}/admin/storefront/pages/new`);
await admin.getByLabel("Title").fill(pageTitle);
await admin.locator("#page-body").fill("## Who we are\n\nA family workshop.");
await admin.getByRole("button", { name: "Save page" }).click();
await admin.waitForURL(/\/admin\/storefront$/, { timeout: 15000 }).catch(() => fail("page not saved", admin));
await admin.getByRole("link", { name: `Customize ${pageTitle}` }).click();
await admin.waitForURL(/\/admin\/storefront\/story-/);
await v(admin.getByRole("list", { name: "Sections" })).waitFor();
// Content pages can't add a second header or footer.
await v(admin.getByRole("button", { name: "Add section" })).click();
if (await v(admin.getByRole("button", { name: /^Header/ })).count()) await fail("content pages offer a header section", admin);
const cta = `Visit our workshop ${run}`;
await v(admin.getByRole("button", { name: /^Call to action/ })).click();
await settings().getByLabel("Title", { exact: true }).fill(cta);
await publish("content page");

const slug = admin.url().split("/").pop();
if (!(await liveHas(`/pages/${slug}`, cta))) await fail("content page section not live", shop);
if (!(await shop.getByRole("heading", { name: "Who we are" }).isVisible())) await fail("page text lost after customizing", shop);

// The settings form now leaves the sections alone.
await admin.goto(`${BASE}/admin/storefront`);
await admin.getByRole("link", { name: `Settings for ${pageTitle}` }).click();
await admin.getByText("Built with sections").waitFor({ timeout: 10000 }).catch(() => fail("form does not say the page uses sections", admin));
await admin.getByRole("button", { name: "Save page" }).click();
await admin.waitForURL(/\/admin\/storefront$/);
if (!(await liveHas(`/pages/${slug}`, cta))) await fail("saving settings wiped the sections", shop);
console.log("Content page: built with sections, live, and the settings form keeps them.");

// ---------------------------------------------------------------- clean up
await admin.getByRole("link", { name: `Settings for ${pageTitle}` }).click();
await admin.getByRole("button", { name: "Delete page" }).click();
await admin.getByRole("button", { name: "Yes, delete" }).click();
await admin.waitForURL(/\/admin\/storefront$/);

await admin.goto(`${BASE}/admin/storefront/template-product`);
await v(admin.getByRole("list", { name: "Sections" })).waitFor();
await selectSection(faq);
await deleteSelected("FAQ");
await selectSection("Product details");
await settings().getByRole("radio", { name: "Left" }).click();
await publish("product clean-up");

await admin.goto(`${BASE}/admin/storefront/template-collection`);
await v(admin.getByRole("list", { name: "Sections" })).waitFor();
await selectSection(note);
await deleteSelected("Rich text");
await selectSection("Product grid");
await settings().getByRole("radio", { name: "4" }).click();
await publish("collection clean-up");

if (errors.length) await fail(`browser errors:\n${errors.join("\n")}`);
console.log("E2E OK");
await browser.close();
