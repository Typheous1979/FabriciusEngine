// Scenario Q — the operator's live representation defect: four alkaline AA cells wired straight to
// an Arduino Uno's VDD with no regulator was displayed as a CONVERSION ("4.8–6.2 V → 5 V via the
// board's own power input through VDD"), inventing a mechanism and a destination rail nobody asked
// for. Corrected: the review shows the DIRECT connection, and the block is the honest
// catalog-resolvable one (ARDUINO-UNO-R3 has no modeled power-input path).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, REPLAY_URL, send, committedTurns } from './support';
import { applyRequirementsDefaults } from '../../src/shared/models';

const BRIEF =
  'Four alkaline AA cells, 4.8 to 6.2 volts, connected directly to the Arduino Uno VDD pin. Do not use a regulator.';

test('Arduino direct VDD: shown as a direct connection, no 5 V rail, no conversion, blocked', async ({
  page,
}) => {
  await page.goto(REPLAY_URL);
  await send(page, BRIEF);
  // #94: preflight raises the blocker ONCE. The person answers the targeted question without
  // restating the project; the unchanged blocker is then carried into review (still blocked).
  await send(page, 'Keep it exactly as I described and show me the review.');
  await expect(committedTurns(page).last()).toContainText('requirements review');

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();
  const power = review.locator('section[aria-label="power details"]');

  // the connection the person actually requested
  await expect(power).toContainText('4.8–6.2 V battery power → ARDUINO-UNO-R3 VDD');
  await expect(power).toContainText('no regulator — as requested');

  // and NONE of the fabricated shapes
  const powerText = (await power.textContent()) ?? '';
  expect(powerText).not.toContain('Claimed conversion');
  expect(powerText).not.toMatch(/→\s*5\s*V/);
  expect(powerText).not.toMatch(/board's own power input/i);
  expect(powerText).not.toMatch(/\bregulator\b(?!\s*—\s*as requested)/i);

  // the honest catalog-resolvable blocker, and generation disabled
  const unresolved = review.getByRole('list', { name: 'unresolved items' });
  await expect(unresolved).toContainText('the catalog has no modeled power-input path for ARDUINO-UNO-R3');
  await expect(page.getByRole('button', { name: 'Confirm and generate' })).toBeDisabled();

  // POST /api/generate refuses server-side; no Design Result is routed
  const fixture = JSON.parse(
    readFileSync(join(import.meta.dirname, '..', 'fixtures', 'q-arduino-direct.json'), 'utf8'),
  ) as { requirements: object };
  const response = await page.request.post(`${REPLAY_URL}/api/generate`, {
    data: { requirements: applyRequirementsDefaults(fixture.requirements) },
  });
  expect(response.status()).toBe(409);
  expect(((await response.json()) as { error: { code: string } }).error.code).toBe('generation-blocked');
  await expect(page.locator('section[aria-label="Design result"]')).toHaveCount(0);
});
