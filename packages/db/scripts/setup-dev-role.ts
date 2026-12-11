/**
 * DEV ONLY: give the RLS-bound app role a login so DATABASE_URL works
 * locally. In production the role and its password are managed by ops.
 * ALTER ROLE has no Prisma query-builder equivalent, so it runs as raw SQL
 * through the Prisma client (owner connection).
 */
import "@crackastore/env/load";
import { createPrisma } from "../src/client";

const owner = process.env.MIGRATE_DATABASE_URL;
const password = process.env.APP_DB_PASSWORD;
if (!owner || !password) {
  console.error("MIGRATE_DATABASE_URL and APP_DB_PASSWORD must be set");
  process.exit(1);
}
if (!/^[\w.-]{8,128}$/.test(password)) {
  console.error("APP_DB_PASSWORD: use 8–128 letters, digits, dot, dash or underscore");
  process.exit(1);
}

const db = createPrisma(owner);
// Role passwords can't be bind parameters; the value is validated above and quoted here.
await db.$executeRawUnsafe(`ALTER ROLE crackastore_app WITH LOGIN PASSWORD '${password}'`);
await db.$disconnect();
console.log("crackastore_app can log in.");
