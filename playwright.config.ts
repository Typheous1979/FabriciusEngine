// Playwright configuration — the keyless browser-acceptance tier (issue #86). Chromium only for this
// initial slice. Determinism over speed: ONE worker, no retries, short explicit timeouts, and no
// sleep-based assertions anywhere (the specs rely on Playwright's auto-retrying expectations).
//
// Both acceptance stacks are started by the webServer runner and torn down by it on success, failure,
// and Ctrl+C — each stack is a single process (Vite runs in-process via its JS API), so there are no
// grandchildren to orphan. Ports are dedicated localhost-only acceptance ports (5276/5277 replay,
// 5286/5287 no-key), strict by construction: an occupied port fails the run with a clear message and
// nothing is ever killed to make room.
//
// Failure evidence only: screenshot + trace retained on failure, video disabled, concise line reporter.

import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'acceptance/tests',
  outputDir: 'test-results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  reporter: [['line']],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    actionTimeout: 5_000,
    navigationTimeout: 10_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npx vite-node acceptance/harness/serve-acceptance.ts replay',
      url: 'http://127.0.0.1:5276',
      reuseExistingServer: false,
      timeout: 60_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command: 'npx vite-node acceptance/harness/serve-acceptance.ts no-key',
      url: 'http://127.0.0.1:5286',
      reuseExistingServer: false,
      timeout: 60_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
  ],
});
