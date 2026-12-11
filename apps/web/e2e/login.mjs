/**
 * Shared merchant session for the E2E suites. Signing in once and reusing
 * the cookies keeps the suites under Better Auth's sign-in rate limit.
 */
import { existsSync } from "node:fs";

const STATE = "e2e/.auth-state.json";
const BASE = process.env.E2E_BASE ?? "http://localhost:3000";

export async function merchantContext(browser, options = {}) {
  if (existsSync(STATE)) {
    const ctx = await browser.newContext({ ...options, storageState: STATE });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/admin`);
    if (!page.url().includes("/login")) {
      await page.close();
      return ctx;
    }
    await ctx.close();
  }
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill("demo@crackastore.com");
  await page.getByLabel("Password", { exact: true }).fill("crackastore-demo-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin/);
  await ctx.storageState({ path: STATE });
  await page.close();
  return ctx;
}
