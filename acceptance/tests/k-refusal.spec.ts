// Scenario K — an explicit refusal stated in conversation remains BINDING: "do not use a
// regulator" survives extraction, the direct arrangement is judged (proven incompatible with the
// datasheet ceiling), generation is disabled, and no refused regulator is invented anywhere.

import { test, expect, REPLAY_URL, send, committedTurns } from './support';

const REFUSAL =
  'Power the desk clock from four alkaline AA cells, 4.8 to 6.2 volts, wired straight to the ESP32-WROOM-32 VDD pin. Do not use a regulator.';

test('"do not use a regulator" stays binding: judged direct path, nothing invented, blocked', async ({
  page,
}) => {
  await page.goto(REPLAY_URL);
  await send(page, REFUSAL);
  // #94: preflight raises the blocker ONCE. The person answers the targeted question without
  // restating the project; the unchanged blocker is then carried into review (still blocked).
  await send(page, 'Keep that requirement unchanged and show me the review.');
  await expect(committedTurns(page).last()).toContainText('requirements review');

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();

  // the refused arrangement is judged, not replaced: the proven violation is on screen
  await expect(review).toContainText('the source can reach 6.2V but ESP32-WROOM-32 VDD accepts at most 3.6V');
  // no regulator is invented for the person who refused one
  await expect(review).not.toContainText('TSR 1-2433');
  await expect(review).not.toContainText(/voltage regulator/i);

  await expect(page.getByRole('button', { name: 'Confirm and generate' })).toBeDisabled();
  await expect(page.locator('section[aria-label="Design result"]')).toHaveCount(0);
});
