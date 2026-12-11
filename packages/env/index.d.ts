/** Walk up from `start` (default: cwd) to the folder holding pnpm-workspace.yaml. */
export function findMonorepoRoot(start?: string): string | null;

/**
 * Load <cwd>/.env.local, <cwd>/.env, <root>/.env.local and <root>/.env into
 * process.env. Never overwrites a variable that is already set; the first file
 * to define a value wins. Returns the files that were read.
 */
export function loadRootEnv(options?: { cwd?: string }): string[];
