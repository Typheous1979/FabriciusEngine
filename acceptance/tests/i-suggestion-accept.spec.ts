// Scenario I — suggestion → bare acceptance → no repeated question, and the concise handoff:
// the assistant proposes ONE display with a short reason; "Sounds good." promotes the carried
// proposal deterministically (real handler code); the interview finishes with the single authored
// handoff message and review shows the accepted choice.

import { test, expect, REPLAY_URL, send, committedTurns } from './support';
import { READY_FOR_REVIEW_MESSAGE } from '../../src/modules/conversation/completion-judgment';

const ASK = 'I want a small desk clock. What display do you suggest?';
const ACCEPT = 'Sounds good.';

test('suggestion accepted by a bare affirmation: no re-ask, concise handoff, choice in review', async ({
  page,
}) => {
  await page.goto(REPLAY_URL);

  await send(page, ASK);
  await expect(committedTurns(page).last()).toContainText('I suggest a 0.96-inch OLED display');

  await send(page, ACCEPT);
  // the concise authored handoff — EXACTLY the single authored message, never a project recap
  await expect(committedTurns(page).last()).toContainText(READY_FOR_REVIEW_MESSAGE);
  const lastAssistant = committedTurns(page).last().locator('.fx-msg-body');
  await expect(lastAssistant).toHaveText(READY_FOR_REVIEW_MESSAGE);

  // the display was proposed exactly ONCE and never re-asked after acceptance
  await expect(committedTurns(page).filter({ hasText: 'Sound good?' })).toHaveCount(1);
  await expect(committedTurns(page).filter({ hasText: 'OLED' })).toHaveCount(1);

  // review shows the accepted choice; generation is available
  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();
  await expect(review.getByRole('list', { name: 'requested functions' })).toContainText(/OLED/i);
  await expect(page.getByRole('button', { name: 'Confirm and generate' })).toBeEnabled();
});
