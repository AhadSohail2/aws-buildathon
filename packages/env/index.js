// Shared environment for every app in the monorepo.
//
// Locally all apps read ONE file: <repo root>/.env (plus an optional
// <repo root>/.env.local for personal overrides). An app can still override a
// value for itself in its own folder (apps/<app>/.env.local, or .env for the
// worker and the db package).
//
// Order (first one wins, and real environment variables always win):
//   1. variables already set (shell, Vercel/AWS project settings, CI)
//   2. <cwd>/.env.local, <cwd>/.env       (per-app override)
//   3. <root>/.env.local, <root>/.env     (shared)
//
// In a deployment there is usually no .env file at all: each app's host
// provides the same variables, and this becomes a no-op.

import { existsSync } from "node:fs";
import path from "node:path";

const ROOT_MARKER = "pnpm-workspace.yaml";

/** Walk up from `start` to the folder holding pnpm-workspace.yaml (null if none). */
export function findMonorepoRoot(start = process.cwd()) {
  let dir = path.resolve(start);
  for (;;) {
    if (existsSync(path.join(dir, ROOT_MARKER))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

const loaded = new Set();

/**
 * Load the shared env files into process.env without overwriting anything
 * already set. Safe to call many times. Returns the files it read.
 */
export function loadRootEnv({ cwd = process.cwd() } = {}) {
  const root = findMonorepoRoot(cwd);
  const dirs = [path.resolve(cwd)];
  if (root && root !== dirs[0]) dirs.push(root);

  const files = [];
  for (const dir of dirs) {
    for (const name of [".env.local", ".env"]) {
      const file = path.join(dir, name);
      if (loaded.has(file) || !existsSync(file)) continue;
      // Node's loader never overwrites a variable that is already set, so the
      // first file to define a value wins.
      process.loadEnvFile(file);
      loaded.add(file);
      files.push(file);
    }
  }
  return files;
}
