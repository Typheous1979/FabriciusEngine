// Scenario N — the concise ready-for-review handoff: a complete one-message brief finishes with
// EXACTLY the single authored handoff message (no project recap, no typed-command instruction) and
// review is immediately available.

import { test, expect, REPLAY_URL, send, committedTurns } from './support';
import { READY_FOR_REVIEW_MESSAGE } from '../../src/modules/conversation/completion-judgment';

const BRIEF = 'A simple USB-powered desk clock with an OLED display. You pick the rest.';

test('the ready handoff is the single authored concise message', async ({ page }) => {
  await page.goto(REPLAY_URL);
  await send(page, BRIEF);

  const lastBody = committedTurns(page).last().locator('.fx-msg-body');
  await expect(lastBody).toHaveText(READY_FOR_REVIEW_MESSAGE);
  // no recap, no typed command taught to a browser
  expect(await lastBody.textContent()).not.toMatch(/generate it|\/done/);

  const reviewButton = page.getByRole('button', { name: 'Review requirements' });
  await expect(reviewButton).toBeEnabled();
  await reviewButton.click();
  await expect(page.locator('section[aria-label="Requirements review"]')).toBeVisible();
});
