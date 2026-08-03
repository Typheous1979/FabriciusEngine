// Shared acceptance-test support: the guarded `test` every spec uses.
//
// The guard is an auto fixture wrapped around each test's page:
//   - every non-localhost network request is REJECTED (aborted) and recorded — the keyless tier must
//     never reach the network, and a single attempt fails the test;
//   - unexpected browser console errors and uncaught page errors fail the test;
//   - unexpectedly failed local requests (transport-level, not scripted HTTP error statuses) fail the
//     test — scripted product refusals (409/422/502/503) are ordinary responses, not failures.
// Specs opt OUT of nothing; a spec that legitimately triggers a console error does not exist in this
// tier (the product treats a console error as a defect — the local-web-review checklist item).

import { test as base, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

export const REPLAY_URL = 'http://127.0.0.1:5276';
export const NOKEY_URL = 'http://127.0.0.1:5286';

const LOCALHOST = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//;

export interface PageGuard {
  nonLocalRequests: string[];
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
  /** Requests the page issued, by URL — lets a spec assert an endpoint was NEVER called. */
  requestedUrls: string[];
}

export const test = base.extend<{ guard: PageGuard }>({
  guard: [
    async ({ page }, use) => {
      const guard: PageGuard = {
        nonLocalRequests: [],
        consoleErrors: [],
        pageErrors: [],
        failedRequests: [],
        requestedUrls: [],
      };

      await page.route('**/*', (route) => {
        const url = route.request().url();
        if (!LOCALHOST.test(url)) {
          guard.nonLocalRequests.push(url);
          return route.abort('blockedbyclient');
        }
        return route.continue();
      });
      page.on('request', (request) => guard.requestedUrls.push(request.url()));
      page.on('console', (message) => {
        if (message.type() !== 'error') return;
        // Chromium logs "Failed to load resource: …" for every non-2xx response. A typed refusal
        // from the local API (409/422/502/503 on /api/*) is a SCRIPTED product answer the specs
        // assert through the UI — not an unexpected error. Everything else still fails the test.
        const url = message.location().url ?? '';
        const isScriptedApiRefusal =
          /Failed to load resource: the server responded with a status of [45]\d\d/.test(message.text()) &&
          LOCALHOST.test(url) &&
          url.includes('/api/');
        if (isScriptedApiRefusal) return;
        guard.consoleErrors.push(message.text());
      });
      page.on('pageerror', (error) => guard.pageErrors.push(String(error)));
      page.on('requestfailed', (request) => {
        // Our own abort of a non-localhost request is already recorded above; everything else is a
        // transport-level failure the deterministic stack must never produce.
        if (LOCALHOST.test(request.url())) {
          guard.failedRequests.push(`${request.url()} — ${request.failure()?.errorText ?? 'failed'}`);
        }
      });

      await use(guard);

      expect(guard.nonLocalRequests, 'no non-localhost network request may occur').toEqual([]);
      expect(guard.consoleErrors, 'no unexpected browser console error may occur').toEqual([]);
      expect(guard.pageErrors, 'no uncaught page error may occur').toEqual([]);
      expect(guard.failedRequests, 'no local request may fail at the transport level').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Send one conversation message: type into the labelled input and press the real Send control. */
export async function send(page: Page, message: string): Promise<void> {
  await page.getByLabel('Your message').fill(message);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
}

/** The committed transcript entries (the pending bubble is structurally outside this list). */
export function committedTurns(page: Page) {
  return page.getByRole('list', { name: 'conversation transcript' }).locator('li');
}
