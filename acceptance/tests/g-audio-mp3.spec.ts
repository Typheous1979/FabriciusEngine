// Scenario G — the unsupported MP3 request with SD storage, decoder, and codec explicitly forbidden,
// and power unspecified. All three root causes block INDEPENDENTLY and visibly (one blocker never
// hides another), nothing forbidden is invented, and no surface claims MP3 playback is supported.

import { test, expect, REPLAY_URL, send, committedTurns } from './support';

const BRIEF =
  'Play MP3 music through the TPA711 amplifier and the Same Sky speaker. No SD card, no decoder, no codec hardware.';

test('MP3 request: power, capability, and forbidden-support blockers each visible; nothing invented', async ({
  page,
}) => {
  await page.goto(REPLAY_URL);
  await send(page, BRIEF);
  // #94: preflight raises the blocker ONCE. The person answers the targeted question without
  // restating the project; the unchanged blocker is then carried into review (still blocked).
  await send(page, 'Keep the MP3 request as it is and show me the review.');
  await expect(committedTurns(page).last()).toContainText('requirements review');

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();
  const unresolved = review.getByRole('list', { name: 'unresolved items' });

  // 1. missing power — both captured power gaps, independent of the audio blockers
  await expect(unresolved).toContainText('supply rail voltage not specified');
  await expect(unresolved).toContainText('power source not specified');

  // 2. the unsupported playback capability, stated as an explicit unresolved request
  await expect(unresolved).toContainText(
    'an amplifier and a speaker satisfy only the physical output stage',
  );

  // 3. the forbidden-support refusal — design-incompatible, nothing invented, with the remediation
  await expect(unresolved).toContainText('explicitly forbidden (SD card, MP3 decoder, codec)');
  await expect(unresolved).toContainText('the forbidden hardware will not be invented');
  await expect(review).toContainText('Change to simple tones, or allow a supported playback architecture');

  // Confirm and generate is disabled
  await expect(page.getByRole('button', { name: 'Confirm and generate' })).toBeDisabled();

  // no claim anywhere that MP3/music playback is supported, and no forbidden hardware appears as a part
  await expect(review).not.toContainText('playback is supported');
  await expect(page.locator('section[aria-label="Design result"]')).toHaveCount(0);
});
