/**
 * Orders list and detail: search, tabs, labels (create, bulk add, filter),
 * full delivery info, status changes and cancelling.
 * Run against a running server:  node e2e/orders.e2e.mjs
 */
import { chromium } from "playwright-core";
import { merchantContext } from "./login.mjs";

const BASE = process.env.E2E_BASE ?? "http://localhost:3000";
const STORE = process.env.E2E_STORE ?? "http://noortextiles.localhost:3000";
const exe = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const run = Date.now().toString(36).toUpperCase();
const customer = `Orders E2E ${run}`;
const labelName = `E2E ${run}`;

const browser = await chromium.launch({ executablePath: exe, headless: true });
const fail = async (msg, page) => {
  if (page) await page.screenshot({ path: "e2e/failure.png", fullPage: true });
  console.error("E2E FAILED:", msg);
  await browser.close();
  process.exit(1);
};

// A customer places an order.
const shop = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
await shop.goto(`${STORE}/products/kashmiri-wool-shawl`);
await shop.getByRole("button", { name: /Add to cart/ }).click();
await shop.waitForURL(/\/cart$/);
await shop.getByRole("link", { name: "Checkout" }).click();
await shop.waitForURL(/\/checkout$/);
await shop.getByLabel("Phone (rider will call)").fill("300 1112223");
await shop.getByLabel("Full name").fill(customer);
await shop.getByLabel("City").selectOption("Lahore");
await shop.getByLabel("Full address").fill("House 9, Street 4, Gulberg III");
await shop.getByRole("button", { name: "Place order" }).click();
await shop.waitForURL(/\/orders\//, { timeout: 15000 }).catch(() => fail("order not placed", shop));
const number = (await shop.getByText(/^#\d+ ·/).first().textContent())?.match(/#(\d+)/)?.[1];
if (!number) await fail("order number not shown", shop);

const ctx = await merchantContext(browser, { viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const row = () => page.getByRole("row").filter({ hasText: `#${number}` });

// Search finds it; the "To confirm" tab has it.
await page.goto(`${BASE}/admin/orders?q=${encodeURIComponent(customer)}`);
await row().waitFor({ timeout: 10000 }).catch(() => fail("search did not find the order", page));
if ((await page.getByRole("row").count()) !== 2) await fail("search returned other orders", page);
await page.getByRole("link", { name: /^To confirm/ }).click();
await page.waitForURL(/view=to_confirm/);
await row().waitFor().catch(() => fail("order missing from To confirm tab", page));

// Create a label, then add it to the selected order from the Actions menu.
await page.getByRole("button", { name: "Labels", exact: true }).click();
const dialog = page.getByRole("dialog", { name: "Order labels" });
await dialog.getByLabel("New label").fill(labelName);
await dialog.getByText("Blue", { exact: true }).click({ force: true });
await dialog.getByRole("button", { name: "Add label" }).click();
await dialog.getByText(labelName, { exact: true }).first().waitFor({ timeout: 10000 }).catch(() => fail("label not created", page));
await dialog.getByRole("button", { name: "Close" }).click();

await row().getByRole("checkbox").check();
await page.getByRole("button", { name: "Actions", exact: true }).click({ timeout: 10000 }).catch(() => fail("Actions menu not available after selecting", page));
await page.getByRole("menuitemcheckbox", { name: labelName }).click();
await page.getByText(/Added .* to 1 order/).waitFor({ timeout: 10000 }).catch(() => fail("label not added", page));
await row().getByText(labelName, { exact: true }).waitFor().catch(() => fail("label not shown on the row", page));

// Filter by the label: only this order.
await page.goto(`${BASE}/admin/orders`);
// The label filter is a custom dropdown (button + listbox), not a native select.
await page.waitForLoadState("networkidle");
await page.getByRole("button", { name: /^Label All labels/ }).click();
await page.getByRole("option").filter({ hasText: labelName }).click();
await page.waitForURL(/label=/);
await row().waitFor().catch(() => fail("label filter lost the order", page));
if ((await page.getByRole("row").count()) !== 2) await fail("label filter shows other orders", page);

// Detail: everything about the delivery is there.
await page.goto(`${BASE}/admin/orders/${number}`);
await page.waitForLoadState("networkidle");
for (const text of [customer, "+92 300 1112223", "House 9, Street 4, Gulberg III", "City matched · Lahore", "Cash on delivery", labelName]) {
  await page.getByText(text, { exact: false }).first().waitFor({ timeout: 10000 }).catch(() => fail(`detail missing "${text}"`, page));
}

// Status: confirm & pack, move back, then cancel.
await page.getByRole("button", { name: "Confirm & mark packed" }).click();
// With "book automatically" on, packing also books the parcel.
const packedMsg = page.getByRole("status").filter({ hasText: /^Packed/ });
await packedMsg.waitFor({ timeout: 15000 }).catch(() => fail("not packed", page));
if ((await packedMsg.textContent())?.startsWith("Packed and booked")) {
  console.log("Auto-book is on: the order was booked straight away.");
  // Booking refreshes the page; open the menu on the settled page.
  await page.reload();
  await page.waitForLoadState("networkidle");
} else {
  await page.getByRole("button", { name: "Change status" }).click();
  await page.getByRole("menuitem", { name: "Back to “To confirm”" }).click();
  await page.getByText("Moved back to “To confirm”.").waitFor({ timeout: 10000 }).catch(() => fail("not moved back", page));
}
await page.getByRole("button", { name: "Change status" }).click();
await page.getByRole("menuitem", { name: "Cancel order" }).click();
await page.getByRole("dialog").getByRole("button", { name: "Cancel order" }).click();
await page.getByText("Cancelled. Stock is back on the shelf.").waitFor({ timeout: 10000 }).catch(() => fail("not cancelled", page));
await page.getByText("Cancelled by the store").waitFor().catch(() => fail("journey missing the cancel", page));

// Internal note survives a reload.
await page.getByLabel("Internal note").fill("Customer asked for evening delivery");
await page.getByRole("button", { name: "Save note" }).click();
await page.getByText("Saved", { exact: true }).waitFor({ timeout: 10000 });
await page.reload();
if ((await page.getByLabel("Internal note").inputValue()) !== "Customer asked for evening delivery") await fail("note not saved", page);

// Clean up the label.
await page.goto(`${BASE}/admin/orders`);
await page.getByRole("button", { name: "Labels", exact: true }).click();
await page.getByRole("button", { name: `Delete label ${labelName}` }).click();
await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
await page.getByRole("dialog").getByText(labelName, { exact: true }).waitFor({ state: "detached", timeout: 10000 }).catch(() => fail("label not deleted", page));

console.log(`Orders: #${number} found by search and tab, labelled and filtered, packed, un-packed and cancelled; note saved.`);
console.log("E2E OK");
await browser.close();
