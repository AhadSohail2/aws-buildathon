import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { findMonorepoRoot, loadRootEnv } from "./index.js";

test("app values win over shared root values, and real env wins over both", () => {
  const root = mkdtempSync(path.join(tmpdir(), "env-"));
  const app = path.join(root, "apps", "demo");
  mkdirSync(app, { recursive: true });
  writeFileSync(path.join(root, "pnpm-workspace.yaml"), "packages: []\n");
  writeFileSync(path.join(root, ".env"), "ENV_T_SHARED=root\nENV_T_OVERRIDE=root\nENV_T_REAL=root\n");
  writeFileSync(path.join(app, ".env.local"), "ENV_T_OVERRIDE=app\n");
  process.env.ENV_T_REAL = "real";

  assert.equal(findMonorepoRoot(app), root);
  const files = loadRootEnv({ cwd: app });

  assert.equal(files.length, 2);
  assert.equal(process.env.ENV_T_SHARED, "root");
  assert.equal(process.env.ENV_T_OVERRIDE, "app");
  assert.equal(process.env.ENV_T_REAL, "real");
  // Loading again is a no-op.
  assert.deepEqual(loadRootEnv({ cwd: app }), []);
});
