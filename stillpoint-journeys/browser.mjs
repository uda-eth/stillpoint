// Shared browser resolution for the proof pack.
//
// This machine has a Playwright package whose expected Chromium build differs
// from the one actually in its cache, so an explicit executablePath is needed
// here. CI installs a matching browser, where Playwright resolves it itself —
// so pinning a local absolute path would break every run off this laptop.
// Resolution order: PROOF_CHROME env → any cached local build → let Playwright decide.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export function playwright() {
  try {
    return require('playwright'); // installed alongside the project (CI)
  } catch {
    return require(path.join(os.homedir(), 'node_modules', 'playwright')); // this laptop
  }
}

export function chromePath(env = process.env) {
  if (env.PROOF_CHROME) return env.PROOF_CHROME;
  const cache = path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  try {
    for (const entry of fs.readdirSync(cache).sort().reverse()) {
      const shell = path.join(cache, entry, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell');
      if (entry.startsWith('chromium_headless_shell-') && fs.existsSync(shell)) return shell;
    }
  } catch {
    // no local cache — Playwright's own resolution is correct (CI)
  }
  return undefined;
}

/** Launch options Playwright accepts as-is; undefined executablePath = its default. */
export function launchOpts() {
  return { executablePath: chromePath() };
}
