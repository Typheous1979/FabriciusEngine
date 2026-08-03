// Scenario H — the failed pending turn and its Retry: a scripted provider-style transport failure
// keeps the failed text visible with safe error copy, moves nothing into the committed transcript,
// and the retry commits the turn exactly once.

import { test, expect, REPLAY_URL, send, committedTurns } from './support';

const OPENER = 'Hello, I want to build a simple night light.';
const FAILING = 'Please add a small status LED to the project.';

test('failed turn: safe error, transcript unchanged, Retry commits exactly once', async ({ page }) => {
  await page.goto(REPLAY_URL);

  // one committed exchange first, so transcript integrity is observable
  await send(page, OPENER);
  await expect(committedTurns(page)).toHaveCount(2);

  // the scripted failure: the pending bubble flips to failed, the text stays visible
  await send(page, FAILING);
  const pending = page.getByTestId('pending-turn');
  await expect(pending).toHaveAttribute('data-status', 'failed');
  await expect(pending).toContainText(FAILING);

  // safe error text: the novice headline + the standing transcript-preserved reassurance —
  // never a stack trace, never a provider payload
  await expect(pending).toContainText('The local server could not reach the model provider');
  await expect(pending).toContainText('Your conversation is still here');
  expect(await pending.textContent()).not.toMatch(/stack|Error:|replay:/);

  // the committed transcript and continuation state have not moved
  await expect(committedTurns(page)).toHaveCount(2);
  await expect(committedTurns(page).filter({ hasText: FAILING })).toHaveCount(0);

  // Retry is available and produces ONE committed user turn, not duplicates
  const retry = pending.getByRole('button', { name: 'Retry' });
  await expect(retry).toBeEnabled();
  await retry.click();

  await expect(committedTurns(page)).toHaveCount(4);
  await expect(committedTurns(page).filter({ hasText: FAILING })).toHaveCount(1);
  await expect(pending).toHaveCount(0);
});
