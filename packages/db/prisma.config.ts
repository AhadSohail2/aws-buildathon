import "@crackastore/env/load";
import { defineConfig } from "prisma/config";

/**
 * Migrations run as the table owner (MIGRATE_DATABASE_URL). The app itself
 * connects as `crackastore_app` (DATABASE_URL) so row-level security applies.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.MIGRATE_DATABASE_URL ?? process.env.DATABASE_URL ?? "",
  },
});
