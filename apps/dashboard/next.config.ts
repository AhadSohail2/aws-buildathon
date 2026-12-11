import type { NextConfig } from "next";
import { loadEnvConfig } from "@next/env";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
loadEnvConfig(rootDir);

const nextConfig: NextConfig = {
  transpilePackages: ["@wapas/database", "@wapas/shared"],
};

export default nextConfig;
