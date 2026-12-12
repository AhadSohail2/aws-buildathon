import { loadRootEnv } from "@crackastore/env";
import type { NextConfig } from "next";

loadRootEnv();

/**
 * When the app is served through a tunnel (e.g. ngrok) in development,
 * SOCIAL_APP_URL points at the tunnel. Next.js blocks dev resources such
 * as live reload from other hosts unless they are listed in allowedDevOrigins,
 * so allow that host. Has no effect in production builds.
 */
function devOriginsFromAppUrl(): string[] {
  const url = process.env.SOCIAL_APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (!url) return [];
  try {
    const { hostname } = new URL(url);
    return hostname === "localhost" || hostname === "127.0.0.1" ? [] : [hostname];
  } catch {
    return [];
  }
}

const nextConfig: NextConfig = {
  allowedDevOrigins: devOriginsFromAppUrl(),
  transpilePackages: [
    "@crackastore/auth",
    "@crackastore/env",
    "@crackastore/db",
    "@crackastore/gateway",
    "@crackastore/ui",
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  env: {
    SOCIAL_APP_URL: process.env.SOCIAL_APP_URL || "http://localhost:3003",
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
    NEXT_PUBLIC_APP_URL: process.env.SOCIAL_APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3003",
  },
  // The post-template renderer (product posts, and the fallback image when AI
  // image generation fails) reads these fonts from disk at runtime; ship them
  // with every API function on Vercel.
  outputFileTracingIncludes: {
    "/api/**/*": ["./src/lib/products/fonts/**"],
  },
};

export default nextConfig;
