import { loadRootEnv } from "@crackastore/env";
import type { NextConfig } from "next";

// One shared .env at the repo root (apps/whatsapp/.env.local still overrides it).
loadRootEnv();

const nextConfig: NextConfig = {
  transpilePackages: ["@crackastore/auth", "@crackastore/db", "@crackastore/shared"],
};

export default nextConfig;
