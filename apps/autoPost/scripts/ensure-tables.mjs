import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadRootEnv } from "../../../packages/env/index.js";

loadRootEnv();

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const init = readFileSync(join(root, "prisma/migrations/20260627154523_init/migration.sql"), "utf8");
const extras = `
DO $type$ BEGIN CREATE TYPE "PostSource" AS ENUM ('AI', 'MANUAL'); EXCEPTION WHEN duplicate_object THEN NULL; END $type$;
ALTER TABLE "generated_posts" ADD COLUMN IF NOT EXISTS "source" "PostSource" NOT NULL DEFAULT 'AI';
CREATE TABLE IF NOT EXISTS "notification_preferences" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "approvalRequests" BOOLEAN NOT NULL DEFAULT true,
  "uploadSuccesses" BOOLEAN NOT NULL DEFAULT true,
  "uploadFailures" BOOLEAN NOT NULL DEFAULT true,
  "accountIssues" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "notification_preferences_userId_key" ON "notification_preferences"("userId");
`;

let sql = init
  .replace(/CREATE TYPE "([^"]+)" AS ENUM \(([^)]+)\);/g, (_m, name, values) =>
    `DO $type$ BEGIN CREATE TYPE "${name}" AS ENUM (${values}); EXCEPTION WHEN duplicate_object THEN NULL; END $type$;`,
  )
  .replace(/UUID/g, "TEXT")
  .replace(/CREATE TABLE "/g, 'CREATE TABLE IF NOT EXISTS "')
  .replace(/CREATE UNIQUE INDEX "/g, 'CREATE UNIQUE INDEX IF NOT EXISTS "')
  .replace(/CREATE INDEX "/g, 'CREATE INDEX IF NOT EXISTS "')
  .replace(/ALTER TABLE "([^"]+)" ADD CONSTRAINT "([^"]+)" ([^;]+);/g, (_m, table, name, def) =>
    `DO $fk$ BEGIN ALTER TABLE "${table}" ADD CONSTRAINT "${name}" ${def}; EXCEPTION WHEN duplicate_object THEN NULL; END $fk$;`,
  );

sql += extras;

const url = process.env.MIGRATE_DATABASE_URL || process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query(sql);
  await client.query("COMMIT");
  console.log("Social Sync tables are in place.");
} catch (err) {
  await client.query("ROLLBACK");
  console.error(err.message);
  process.exit(1);
} finally {
  await client.end();
}
