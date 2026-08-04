// Scenario D — the INVALID direct power path: the bounded four-AA source wired straight to the
// ESP32's VDD with the regulator explicitly refused. The proven design-incompatible violation blocks
// review-side AND server-side; no Design Result is routed; no regulator is invented.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, REPLAY_URL, send, committedTurns } from './support';
import { applyRequirementsDefaults } from '../../src/shared/models';

const BRIEF =
  "Connect the four alkaline AA cells, 4.8 to 6.2 volts, directly to the ESP32-WROOM-32's VDD pin. Do not use a regulator.";

test('direct power path: design-incompatible blocker, generation disabled and refused server-side', async ({
  page,
}) => {
  await page.goto(REPLAY_URL);
  await send(page, BRIEF);
  // #94: preflight raises the blocker ONCE. The person answers the targeted question without
  // restating the project; the unchanged blocker is then carried into review (still blocked).
  await send(page, 'Keep the direct connection unchanged and show me the review.');
  await expect(committedTurns(page).last()).toContainText('requirements review');

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();

  // the proven violation, with the datasheet ceiling named — a design-incompatible blocker
  await expect(review).toContainText('the source can reach 6.2V but ESP32-WROOM-32 VDD accepts at most 3.6V');

  // no regulator is invented anywhere on the review
  await expect(review).not.toContainText('TSR 1-2433');

  // Confirm and generate is disabled, with the block reason rendered beside it
  const generate = page.getByRole('button', { name: 'Confirm and generate' });
  await expect(generate).toBeDisabled();
  await expect(review).toContainText('Generation is blocked: unresolved power or controller information');

  // POST /api/generate refuses server-side with the typed generation-blocked code
  const fixture = JSON.parse(
    readFileSync(join(import.meta.dirname, '..', 'fixtures', 'd-power-direct.json'), 'utf8'),
  ) as { requirements: object };
  const response = await page.request.post(`${REPLAY_URL}/api/generate`, {
    data: { requirements: applyRequirementsDefaults(fixture.requirements) },
  });
  expect(response.status()).toBe(409);
  const body = (await response.json()) as { ok: boolean; error: { code: string } };
  expect(body.ok).toBe(false);
  expect(body.error.code).toBe('generation-blocked');

  // the Design Result screen is neither routed nor rendered
  await expect(page.locator('section[aria-label="Design result"]')).toHaveCount(0);
  await expect(page.locator('nav[aria-label="progress"] [aria-current="step"]')).toHaveText(
    'Requirements review',
  );
});
