/**
 * Loads the supply-chain demo for one store: 4 made-up suppliers (Lahore,
 * Faisalabad, Karachi; Roman Urdu, Urdu and English) and the low-stock
 * product "Blue lawn kameez, medium" (3 left, alert at 10). Safe to re-run.
 *
 *   pnpm --filter @crackastore/supply-chain seed:demo -- --store noortextiles [--window 2] [--api-key]
 *
 * --window   quote window in minutes for this store (default 1, so the demo
 *            finishes quickly; the normal default is 120)
 * --api-key  also create an API key for MCP / REST and print it once
 */
import "@crackastore/env/load";
import { prisma } from "@crackastore/db";
import { createApiKey } from "../lib/supply/apiKeys";
import type { SupplyCtx } from "../lib/supply/context";
import { seedDemo } from "../lib/supply/demo";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return undefined;
  const next = process.argv[i + 1];
  return next && !next.startsWith("--") ? next : "";
}

async function main() {
  const slug = arg("store");
  const tenant = slug
    ? await prisma().tenant.findUnique({ where: { slug }, select: { id: true, name: true, slug: true } })
    : await prisma().tenant.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, slug: true } });
  if (!tenant) throw new Error(slug ? `No store with slug "${slug}"` : "No stores yet; create one on the platform first");

  const ctx: SupplyCtx = { merchantId: tenant.id, source: "system", actor: "system", actorName: "demo seed" };
  const window = Number(arg("window") || 1);
  const { product, suppliers } = await seedDemo(ctx, { quoteWindowMinutes: Number.isFinite(window) && window > 0 ? window : 1 });

  console.log(`Demo data loaded for ${tenant.name} (${tenant.slug}), merchantId ${tenant.id}`);
  console.log(`  Product: ${product.name}, ${product.variant} (id ${product.id}), stock ${product.stock}, alert at ${product.lowStockAt}`);
  for (const s of suppliers) console.log(`  Supplier: ${s.name} ${s.phone} [${s.key}]`);
  console.log(`  Quote window: ${window} min`);

  if (arg("api-key") !== undefined) {
    const { key } = await createApiKey({ ...ctx, actorName: "demo seed" }, { name: "Demo agent" });
    console.log(`\nAPI key (shown once, store it now): ${key}`);
  }
}

main()
  .then(() => prisma().$disconnect())
  .catch(async (e) => {
    console.error(e instanceof Error ? e.message : e);
    await prisma().$disconnect();
    process.exit(1);
  });
