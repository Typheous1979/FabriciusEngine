// Scenario O — the EXACT operator live transcript that exposed the four review defects, replayed
// end-to-end over the real stack:
//   1. "LCD instead of the OLED" (LCD already accepted) → reaffirmation, NOT a contradiction: no
//      clarification, no redundant display question, and the interview can still finish;
//   2. "ESP32 VDD" settles the controller family → the generic controller question is asked ONCE
//      and never repeated; only the narrow exact-board question follows;
//   3. the direct-VDD request is acknowledged WITHOUT endorsement ("must be checked", never
//      "that's your power setup");
//   4. the direct claim is represented honestly (no invented 4.8 V rail) and review shows the
//      6.2 V vs 3.6 V design-incompatible violation with generation blocked.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, REPLAY_URL, send, committedTurns } from './support';
import { READY_FOR_REVIEW_MESSAGE } from '../../src/modules/conversation/completion-judgment';
import { applyRequirementsDefaults } from '../../src/shared/models';

const T1 = 'I want a desk clock. What display do you suggest?';
const T2 = 'Sounds good';
const T3 = 'Actually use an LCD instead of the OLED.';
const T4 =
  'Four alkaline AA cells, 4.8 to 6.2 volts, connected straight to the ESP32 VDD. Do not use a regulator.';
const T5 = "It's an ESP32-WROOM-32.";

test('the exact live transcript: reaffirmation, family inference, honest acknowledgement, honest blocker', async ({
  page,
}) => {
  await page.goto(REPLAY_URL);

  await send(page, T1);
  await expect(committedTurns(page).last()).toContainText('I suggest a 16x2 LCD display');

  await send(page, T2);
  await expect(committedTurns(page).last()).toContainText('Which microcontroller');

  await send(page, T3);
  // no clarification question — the reaffirmation is acknowledged and the interview moves ON
  await expect(committedTurns(page).last()).toContainText('the 16x2 LCD stays');
  await expect(committedTurns(page).last()).not.toContainText('which');

  await send(page, T4);
  const acknowledgement = committedTurns(page).last();
  // safety-aware acknowledgement: recorded + must-be-checked + the ONE narrow question
  await expect(acknowledgement).toContainText("I've recorded four alkaline AA cells connected directly to ESP32 VDD");
  await expect(acknowledgement).toContainText('may exceed the supported input range');
  await expect(acknowledgement).toContainText('exact ESP32 board or module');
  // never endorsed
  expect(await acknowledgement.textContent()).not.toMatch(/that's your power setup|valid|suitable|finalized/i);
  // the generic controller question was asked exactly once (turn 2) and never re-asked
  await expect(committedTurns(page).filter({ hasText: 'Which microcontroller do you have in mind' })).toHaveCount(1);

  await send(page, T5);
  // #94: preflight raises the blocker ONCE. The person answers the targeted question without
  // restating the project; the unchanged blocker is then carried into review (still blocked).
  await send(page, 'Leave it as I described and show me the review.');
  // the false contradiction did not survive: the interview finishes with the concise handoff
  await expect(committedTurns(page).last().locator('.fx-msg-body')).toHaveText(READY_FOR_REVIEW_MESSAGE);
  // no assistant turn ever asked a display clarification after the reaffirmation
  await expect(committedTurns(page).filter({ hasText: 'display do you suggest' })).toHaveCount(1); // the USER's turn 1 only
  await expect(committedTurns(page).filter({ hasText: 'Sound good?' })).toHaveCount(1);

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();

  // the accepted LCD (not OLED) is the requested display
  const functions = review.getByRole('list', { name: 'requested functions' });
  await expect(functions).toContainText(/LCD/i);
  await expect(functions).not.toContainText(/OLED/i);

  // the direct representation: bounded source into VDD — no invented 4.8 V destination anywhere
  expect(await review.textContent()).not.toMatch(/4\.8\s?V rail|→\s?4\.8/);
  // the proven design-incompatible violation, generation disabled
  await expect(review).toContainText('the source can reach 6.2V but ESP32-WROOM-32 VDD accepts at most 3.6V');
  await expect(review).not.toContainText('TSR 1-2433'); // the refusal stays binding — nothing invented
  await expect(page.getByRole('button', { name: 'Confirm and generate' })).toBeDisabled();

  // POST /api/generate refuses server-side with the typed code
  const fixture = JSON.parse(
    readFileSync(join(import.meta.dirname, '..', 'fixtures', 'o5-live-exact-board.json'), 'utf8'),
  ) as { requirements: object };
  const response = await page.request.post(`${REPLAY_URL}/api/generate`, {
    data: { requirements: applyRequirementsDefaults(fixture.requirements) },
  });
  expect(response.status()).toBe(409);
  expect(((await response.json()) as { error: { code: string } }).error.code).toBe('generation-blocked');
});
