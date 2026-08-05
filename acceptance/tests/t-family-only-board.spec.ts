// Scenario T — the adversary blocker in the browser: a FAMILY-ONLY controller must never gain
// exact-board safety evidence. The fallback may be placed and disclosed for representation, but
// review must block on identity and no surface may claim a proven power chain.

import { test, expect, REPLAY_URL, send, committedTurns } from './support';

const BRIEF = 'A logger on a Raspberry Pi Pico, powered from a 4 to 5 volt pack into VSYS.';

test('family-only controller: identity blocks, no exact-board proof, generation disabled', async ({
  page,
}) => {
  await page.goto(REPLAY_URL);
  await send(page, BRIEF);
  // #94: preflight raises the blocker ONCE. The person answers the targeted question without
  // restating the project; the unchanged blocker is then carried into review (still blocked).
  await send(page, 'I don\'t know the exact board — show me the review.');
  await expect(committedTurns(page).last()).toContainText('requirements review');

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();

  // the blocker is IDENTITY, and it is the person's to resolve
  const unresolved = review.getByRole('list', { name: 'unresolved items' });
  await expect(unresolved).toContainText('the exact board is not known');
  await expect(review).toContainText("give the board's manufacturer and model/part number");

  const reviewText = (await review.textContent()) ?? '';
  // the fallback module is never cited as evidence, and nothing claims a proven chain
  expect(reviewText).not.toContain('RASPBERRY-PI-PICO');
  expect(reviewText).not.toMatch(/proven to supply every declared rail/);
  expect(reviewText).not.toMatch(/\bVSYS accepts\b|1\.8.*5\.5/);

  // no positive supply-compatibility proof for a controller nobody named
  expect(reviewText).not.toMatch(/3\.3V ok|5V ok/);
  expect(reviewText).not.toMatch(/\bmet\b/);

  // generation stays blocked — the structural verdict is unknown, never met
  await expect(page.getByRole('button', { name: 'Confirm and generate' })).toBeDisabled();
  await expect(page.locator('section[aria-label="Design result"]')).toHaveCount(0);
});
