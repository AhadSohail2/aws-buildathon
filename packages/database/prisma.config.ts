import { config } from "dotenv";
import { defineConfig, env } from "prisma/config";
import { resolve } from "node:path";

config({ path: resolve(import.meta.dirname, "../../.env") });
config({ path: resolve(import.meta.dirname, "../../.env.local") });
config({ path: resolve(import.meta.dirname, ".env") });

// Prefer DIRECT_URL for migrations; fall back so `prisma generate` can run without Neon.
if (!process.env.DIRECT_URL && process.env.DATABASE_URL) {
  process.env.DIRECT_URL = process.env.DATABASE_URL;
}

if (!process.env.DIRECT_URL) {
  process.env.DIRECT_URL =
    "postgresql://postgres:postgres@localhost:5432/wapas?schema=public";
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DIRECT_URL"),
  },
});
