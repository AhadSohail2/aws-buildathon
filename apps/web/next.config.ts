import { loadRootEnv } from "@crackastore/env";
import type { NextConfig } from "next";

// One shared .env at the repo root (apps/web/.env.local still overrides it).
loadRootEnv();

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
    // Prerendering reads Postgres: keep build workers and per-worker
    // concurrency within the database's connection budget.
    staticGenerationMaxConcurrency: 4,
    staticGenerationMinPagesPerWorker: 50,
    staticGenerationRetryCount: 1,
    // Product photos and editor images are up to 8 MB (lib/storage.ts).
    serverActions: { bodySizeLimit: "9mb" },
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
