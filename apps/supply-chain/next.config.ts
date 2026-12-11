import { loadRootEnv } from "@crackastore/env";
import type { NextConfig } from "next";

// One shared .env at the repo root (apps/supply-chain/.env.local still overrides it).
loadRootEnv();

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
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
