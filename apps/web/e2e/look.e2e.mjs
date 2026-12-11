/**
 * End-to-end: the store's look. The merchant applies a ready-made theme,
 * changes the heading font and input style, uploads a logo (with separate
 * phone and computer sizes) and a browser icon, and crops a section photo;
 * every change shows on the live store. Then everything is put back.
 */
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { merchantContext } from "./login.mjs";

const BASE = process.env.E2E_BASE ?? "http://localhost:3000";
const STORE = process.env.E2E_STORE ?? "http://noortextiles.localhost:3000";
const exe = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const run = Date.now().toString(36);

// Test images: a transparent logo, a square icon and a wide photo.
const files = { logo: join(tmpdir(), `logo-${run}.png`), icon: join(tmpdir(), `icon-${run}.png`), photo: join(tmpdir(), `photo-${run}.jpg`) };
await sharp({ create: { width: 480, height: 120, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: Buffer.from('<svg width="480" height="120"><text x="10" y="90" font-size="90" fill="#9C3D2A">NOOR</text></svg>') }])
  .png()
  .toFile(files.logo);
await sharp({ create: { width: 256, height: 256, channels: 3, background: "#9C3D2A" } }).png().toFile(files.icon);
await sharp({ create: { width: 1600, height: 900, channels: 3, background: "#2D6A6A" } }).jpeg().toFile(files.photo);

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
const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
watch(phone, "phone");

const panel = () => v(admin.getByRole("complementary", { name: "Sections and theme" }));
const settings = () => v(admin.getByRole("complementary", { name: "Section settings" }));
const openGroup = async (name) => {
  const group = panel().locator("details").filter({ has: admin.getByRole("heading", { name, exact: true }) });
  if (!(await group.evaluate((d) => d.open))) await group.locator("summary").click();
};
const publish = async (what) => {
  await v(admin.getByRole("button", { name: "Publish", exact: true })).click();
  await v(admin.getByRole("button", { name: "Published" })).waitFor({ timeout: 10000 }).catch(() => fail(`${what}: publish did not complete`, admin));
};
/** Reload the live page until check() passes (publishing invalidates the cache). */
const liveUntil = async (page, path, check) => {
  for (let i = 0; i < 24; i++) {
    await page.goto(`${STORE}${path}`);
    if (await check()) return true;
    await page.waitForTimeout(500);
  }
  return false;
};

// ---------------------------------------------------------------- theme, fonts, inputs
await admin.goto(`${BASE}/admin/storefront/home`);
await v(admin.getByRole("list", { name: "Sections" })).waitFor();
await admin.waitForTimeout(1500); // hydration
await v(admin.getByRole("radio", { name: "Theme" })).click();
await panel().getByRole("radio", { name: /^Luxe theme/ }).click();
if ((await panel().getByRole("radio", { name: /^Luxe theme/ }).getAttribute("aria-checked")) !== "true") await fail("Luxe theme not applied", admin);
// Fine-tune after applying: Playfair headings, underlined inputs.
await openGroup("Fonts");
await panel().getByRole("button", { name: /^Heading font/ }).click();
await panel().getByRole("radio", { name: "Playfair Display" }).click();
await openGroup("Inputs");
await panel().getByRole("radiogroup", { name: "Input style" }).getByRole("radio", { name: "Underlined" }).click();

// ---------------------------------------------------------------- logo and icon
await openGroup("Logo and icon");
await panel().locator('input[type="file"]').nth(0).setInputFiles(files.logo);
await panel().getByRole("button", { name: "Remove logo" }).waitFor({ timeout: 20000 }).catch(() => fail("logo did not upload", admin));
await panel().getByLabel("Logo height on computers").fill("60");
await panel().getByLabel("Logo height on phones").fill("28");
await panel().locator('input[type="file"]').nth(1).setInputFiles(files.icon);
await panel().getByRole("button", { name: "Remove browser icon" }).waitFor({ timeout: 20000 }).catch(() => fail("icon did not upload", admin));
await publish("look");

if (
  !(await liveUntil(shop, "/", async () => /Playfair/.test(await shop.locator("main h1, main h2").first().evaluate((el) => getComputedStyle(el).fontFamily))))
) {
  await fail("heading font not live", shop);
}
const heading = await shop.locator("main h2").first().evaluate((el) => getComputedStyle(el).textTransform);
if (heading !== "uppercase") await fail(`Luxe headings should be capitals, got ${heading}`, shop);
const logo = shop.getByRole("banner").getByRole("img", { name: /Noor/ });
const logoH = (await logo.boundingBox())?.height;
if (logoH !== 60) await fail(`desktop logo is ${logoH}px, expected 60`, shop);
const icon = await shop.locator('link[rel="icon"]').first().getAttribute("href");
if (!icon?.includes("/media/")) await fail(`browser icon not set (got ${icon})`, shop);
const borders = () => shop.locator("#search-page-q").evaluate((el) => { const s = getComputedStyle(el); return [s.borderTopWidth, s.borderBottomWidth]; });
if (!(await liveUntil(shop, "/search?q=shawl", async () => { const [top, bottom] = await borders(); return top === "0px" && bottom !== "0px"; }))) {
  await fail(`search box is not underlined (borders ${(await borders()).join(" ")})`, shop);
}

await phone.goto(STORE);
const phoneH = (await phone.getByRole("banner").getByRole("img", { name: /Noor/ }).boundingBox())?.height;
if (phoneH !== 28) await fail(`phone logo is ${phoneH}px, expected 28`, phone);
console.log("Look: Luxe theme + Playfair + underlined inputs live; logo 60px on computers, 28px on phones; browser icon set.");

// ---------------------------------------------------------------- crop a section photo
await v(admin.getByRole("radio", { name: "Sections" })).click();
await v(admin.getByRole("button", { name: "Add section" })).click();
await v(admin.getByRole("button", { name: /^Image with text/ })).click();
const story = `Cropped story ${run}`;
await settings().getByLabel("Title", { exact: true }).fill(story);
await settings().locator('input[type="file"]').first().setInputFiles(files.photo);
await settings().getByRole("button", { name: "Crop and focus" }).click({ timeout: 20000 }).catch(() => fail("photo did not upload", admin));
const area = settings().getByRole("slider", { name: "Focus point" });
await area.focus();
for (let i = 0; i < 3; i++) await admin.keyboard.press("Shift+ArrowRight"); // 50% -> 80%
await settings().getByLabel("Zoom").fill("150");
await settings().getByRole("radiogroup", { name: "Image size" }).getByRole("radio", { name: "Large" }).click();
await settings().getByLabel("Image shape").selectOption({ label: "Square" });
await publish("cropped photo");

if (!(await liveUntil(shop, "/", () => shop.getByRole("heading", { name: story }).isVisible()))) await fail("cropped section not live", shop);
const photo = shop.locator("section").filter({ has: shop.getByRole("heading", { name: story }) }).locator("img").first();
const style = (await photo.getAttribute("style")) ?? "";
if (!style.includes("80% 50%") || !style.includes("scale(1.5)")) await fail(`crop not applied on the live store (style ${style})`, shop);
const frame = await photo.evaluate((el) => { const r = el.parentElement.getBoundingClientRect(); return Math.round((r.width / r.height) * 100) / 100; });
if (frame !== 1) await fail(`photo frame is not square (ratio ${frame})`, shop);
console.log("Image: focus point, zoom, size and square shape live.");

// ---------------------------------------------------------------- clean up
await v(admin.getByRole("toolbar", { name: "Image with text actions" })).getByRole("button", { name: "Delete Image with text" }).click();
await v(admin.getByRole("radio", { name: "Theme" })).click();
await openGroup("Logo and icon");
await panel().getByRole("button", { name: "Remove logo" }).click();
await panel().getByRole("button", { name: "Remove browser icon" }).click();
await openGroup("Themes");
await panel().getByRole("radio", { name: /^Classic theme/ }).click();
if ((await panel().getByRole("radio", { name: /^Classic theme/ }).getAttribute("aria-checked")) !== "true") await fail("Classic theme not restored", admin);
await publish("clean-up");
if (!(await liveUntil(shop, "/", async () => !(await shop.getByRole("banner").getByRole("img").count())))) await fail("logo still live after removing it", shop);

if (errors.length) await fail(`browser errors:\n${errors.join("\n")}`);
console.log("E2E OK");
await browser.close();
