import { defineConfig } from "@trigger.dev/sdk";
import { additionalFiles } from "@trigger.dev/build/extensions/core";
import { prismaExtension } from "@trigger.dev/build/extensions/prisma";

/**
 * Trigger.dev configuration.
 *
 * The project ref is read from TRIGGER_PROJECT_REF so it is never hard-coded.
 * TRIGGER_SECRET_KEY (dev or prod key from the dashboard) lets the Next.js app
 * trigger tasks.
 *
 * Tasks in ./trigger:
 *  - publish-due      every minute: publish APPROVED posts whose time has come
 *  - daily-check      hourly: missed-post detection + generation + routing
 *  - product-drafts   every 10 min: draft posts for new store products
 *  - approval-timer   delayed: auto-post when an approval request times out
 *  - brand-analysis   on demand: refresh an account's brand analysis
 *
 * Local: `npx trigger.dev@4.9.7 dev`. Deploy: `npx trigger.dev@4.9.7 deploy`.
 */
export default defineConfig({
  project: process.env.TRIGGER_PROJECT_REF ?? "proj_REPLACE_ME",
  dirs: ["./trigger"],
  runtime: "node",
  // Most agent work (fetch + AI generation + publish) can run long; allow up to 10 min.
  maxDuration: 600,
  retries: {
    enabledInDev: false,
    default: {
      maxAttempts: 3,
      minTimeoutInMs: 1000,
      maxTimeoutInMs: 30000,
      factor: 2,
      randomize: true,
    },
  },
  build: {
    // sharp ships native binaries; install it in the deploy image, don't bundle it.
    external: ["sharp"],
    extensions: [
      // Prisma 7 + prisma-client-js: generate the client during the deploy build.
      prismaExtension({ mode: "legacy", configFile: "./prisma.config.ts" }),
      // Fonts read from disk by the post-template renderer.
      additionalFiles({ files: ["./src/lib/products/fonts/**"] }),
    ],
  },
});
