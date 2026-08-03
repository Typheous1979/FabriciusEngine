// Scenario L — an active contradiction produces ONE targeted clarification and deterministically
// blocks the ready handoff (even though the judge said done+sufficient); resolving it lets the
// interview finish.

import { test, expect, REPLAY_URL, send, committedTurns } from './support';
import { READY_FOR_REVIEW_MESSAGE } from '../../src/modules/conversation/completion-judgment';

const CONTRADICTORY = 'A desk clock that is battery powered, but USB only please.';
const RESOLUTION = 'USB only please.';

test('a contradiction yields one clarification, never a guessed resolution or a premature handoff', async ({
  page,
}) => {
  await page.goto(REPLAY_URL);

  await send(page, CONTRADICTORY);
  // the REAL gate refused ready-for-review: one targeted clarification instead
  await expect(committedTurns(page).last()).toContainText('which should the clock use');
  await expect(committedTurns(page).filter({ hasText: READY_FOR_REVIEW_MESSAGE })).toHaveCount(0);

  await send(page, RESOLUTION);
  // the same-topic decision retires the contradiction — NOW the interview may finish
  await expect(committedTurns(page).last()).toContainText(READY_FOR_REVIEW_MESSAGE);

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm and generate' })).toBeEnabled();
});
