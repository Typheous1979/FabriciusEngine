// Scenario J — a correction supersedes the earlier accepted choice: "use an OLED instead of the
// LCD" leaves ONLY the OLED in Requirements Review; the superseded LCD appears nowhere as a
// requested function.

import { test, expect, REPLAY_URL, send, committedTurns } from './support';

const CORRECTION = 'Actually, use an OLED instead of the LCD for my desk clock.';

test('a corrected display choice replaces the prior choice in review', async ({ page }) => {
  await page.goto(REPLAY_URL);
  await send(page, CORRECTION);
  await expect(committedTurns(page).last()).toContainText('requirements review');

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();

  const functions = review.getByRole('list', { name: 'requested functions' });
  await expect(functions).toContainText(/OLED/i);
  // the superseded value does not appear as a requested function
  await expect(functions).not.toContainText(/LCD/i);
  await expect(page.getByRole('button', { name: 'Confirm and generate' })).toBeEnabled();
});
