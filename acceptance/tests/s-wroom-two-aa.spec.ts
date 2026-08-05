// Scenario S — the operator's case C lower bound: the EXACT ESP32-WROOM-32 with a direct two-AA
// source (2.4–3.2 V). The modeled VDD window is 3.0–3.6 V, so the source's LOWER bound proves the
// arrangement incompatible. Nothing may describe it as safe.

import { test, expect, REPLAY_URL, send, committedTurns } from './support';

const BRIEF =
  'Two alkaline AA cells, 2.4 to 3.2 volts, wired straight to the VDD pin of my ESP32-WROOM-32. No regulator.';

test('exact WROOM-32 with a two-AA direct source: violated on the lower bound, never called safe', async ({
  page,
}) => {
  await page.goto(REPLAY_URL);
  await send(page, BRIEF);
  // #94: preflight raises the blocker ONCE. The person answers the targeted question without
  // restating the project; the unchanged blocker is then carried into review (still blocked).
  await send(page, 'Keep the two cells as they are and show me the review.');
  await expect(committedTurns(page).last()).toContainText('requirements review');

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();

  // the exact part IS established here, so its modeled window decides
  await expect(review.locator('section[aria-label="power details"]')).toContainText(
    '2.4–3.2 V battery power → ESP32-WROOM-32 VDD',
  );
  const unresolved = review.getByRole('list', { name: 'unresolved items' });
  await expect(unresolved).toContainText('the source can fall to 2.4V');
  await expect(unresolved).toContainText('minimum VDD accepts');

  // no derived rail, no conversion, and no safety claim anywhere
  const reviewText = (await review.textContent()) ?? '';
  expect(reviewText).not.toMatch(/3\.3\s*V rail/);
  expect(reviewText).not.toContain('Claimed conversion');
  expect(reviewText).not.toMatch(/\bis safe\b|will work|fits within limits|suitable\b/i);

  await expect(page.getByRole('button', { name: 'Confirm and generate' })).toBeDisabled();
  await expect(page.locator('section[aria-label="Design result"]')).toHaveCount(0);
});
