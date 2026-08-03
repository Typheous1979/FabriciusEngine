// npm run acceptance:keyless — the keyless browser-acceptance runner (issue #86).
//
// Preflight ONLY, then hand off to Playwright: the pinned Chromium binary must exist (fail with the
// exact install instruction, never download implicitly), and the harness itself (which every stack
// starts through) re-guards that no provider credential variable is present. Dependency surface is
// node: builtins plus playwright-core (already a transitive dependency of @playwright/test).

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import console from 'node:console';
import process from 'node:process';

let executable;
try {
  const { chromium } = await import('playwright-core');
  executable = chromium.executablePath();
} catch {
  executable = undefined;
}

if (executable === undefined || !existsSync(executable)) {
  console.error('acceptance:keyless — the pinned Playwright Chromium browser is not installed.');
  console.error('Install it once with:  npm run acceptance:install');
  process.exit(1);
}

const result = spawnSync('npx', ['playwright', 'test'], { stdio: 'inherit' });
process.exit(result.status ?? 1);
