// Scenario F — the direct speaker rejection: the speaker wired straight to a GPIO with the amplifier
// explicitly refused. The refusal is binding (no amplifier invented), the direct-drive violation is
// shown, generation is disabled review-side and refused server-side, and no unsafe wiring exists.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, REPLAY_URL, send, committedTurns } from './support';
import { applyRequirementsDefaults } from '../../src/shared/models';

const BRIEF =
  'Same Sky CDS-25148-L100 speaker connected directly to an ESP32 GPIO pin. Do not use an amplifier.';

test('direct speaker: binding refusal, direct-drive violation, generation blocked', async ({ page }) => {
  await page.goto(REPLAY_URL);
  await send(page, BRIEF);
  // #94: preflight raises the blocker ONCE. The person answers the targeted question without
  // restating the project; the unchanged blocker is then carried into review (still blocked).
  await send(page, 'Keep the speaker wired as I described and show me the review.');
  await expect(committedTurns(page).last()).toContainText('requirements review');

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();

  // the direct-drive violation, naming the modeled signal and the exact speaker
  await expect(review).toContainText('cannot directly drive');
  await expect(review).toContainText('CDS-25148-L100');

  // the refusal stays binding: no amplifier is invented anywhere on the review
  await expect(review).not.toContainText('TPA711');

  // Confirm and generate is disabled
  const generate = page.getByRole('button', { name: 'Confirm and generate' });
  await expect(generate).toBeDisabled();

  // POST /api/generate refuses server-side
  const fixture = JSON.parse(
    readFileSync(join(import.meta.dirname, '..', 'fixtures', 'f-audio-direct.json'), 'utf8'),
  ) as { requirements: object };
  const response = await page.request.post(`${REPLAY_URL}/api/generate`, {
    data: { requirements: applyRequirementsDefaults(fixture.requirements) },
  });
  expect(response.status()).toBe(409);
  expect(((await response.json()) as { error: { code: string } }).error.code).toBe('generation-blocked');

  // no Design Result, no unsafe speaker connection produced
  await expect(page.locator('section[aria-label="Design result"]')).toHaveCount(0);
  await expect(page.locator('nav[aria-label="progress"] [aria-current="step"]')).toHaveText(
    'Requirements review',
  );
});
