// Scenario M — no visible placeholder leakage: the extraction payload deliberately carries literal
// <UNKNOWN> placeholders (an unnamed speaker identity and a placeholder-bearing note); the REAL
// deterministic scrub drops them, so neither Requirements Review nor the Design Result ever shows
// UNKNOWN anywhere, while the honest unnamed-speaker path still produces a real catalog selection.

import { test, expect, REPLAY_URL, send, committedTurns } from './support';

const BRIEF = 'A doorbell chime through some speaker, whatever fits.';

test('literal <UNKNOWN> never reaches review or the design result', async ({ page }) => {
  await page.goto(REPLAY_URL);
  await send(page, BRIEF);
  await expect(committedTurns(page).last()).toContainText('requirements review');
  // no placeholder in the conversation surface
  expect(await page.locator('main').textContent()).not.toContain('UNKNOWN');

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();
  expect(await review.textContent()).not.toContain('UNKNOWN');
  // the scrubbed note survives without the placeholder token
  await expect(review).toContainText('Doorbell chime');

  const generate = page.getByRole('button', { name: 'Confirm and generate' });
  await expect(generate).toBeEnabled();
  await generate.click();

  const result = page.locator('section[aria-label="Design result"]');
  await expect(result).toBeVisible();
  expect(await result.textContent()).not.toContain('UNKNOWN');
  // the unnamed speaker resolved honestly through the catalog (no placeholder, no invention)
  await expect(result).toContainText('CDS-25148-L100');
  await expect(result).toContainText('TPA711');
});
