// Scenario B — the pending/thinking state over a deterministically DELAYED replay turn: optimistic
// pending bubble, provider-neutral thinking status, elapsed seconds without ETA or percentage, an
// unchanged committed transcript, duplicate submission blocked, and exactly-once replacement.

import { test, expect, REPLAY_URL, send, committedTurns } from './support';

const OPENER = 'Hello, I want to build a simple night light.';
const DELAYED = 'It should turn on automatically when the room gets dark.';

test('pending turn: immediate bubble, thinking status, elapsed timer, single commit', async ({ page }) => {
  await page.goto(REPLAY_URL);
  await expect(page.getByLabel('runtime mode')).toContainText('Local live engine — model deterministic-replay');

  // commit one exchange first, so "committed transcript remains unchanged" is observable
  await send(page, OPENER);
  await expect(committedTurns(page)).toHaveCount(2);

  // the delayed turn: submitted text appears immediately as pending
  await send(page, DELAYED);
  const pending = page.getByTestId('pending-turn');
  await expect(pending).toContainText(DELAYED);
  await expect(pending).toHaveAttribute('data-status', 'pending');

  // "Fabricius is thinking…" + elapsed seconds, no ETA and no percentage
  await expect(page.getByText('Fabricius is thinking…')).toBeVisible();
  await expect(page.getByTestId('pending-elapsed')).toHaveText(/^\d+s$/);
  expect(await pending.textContent()).not.toMatch(/%|\beta\b|estimat/i);

  // the committed transcript has not moved, and duplicate submission is blocked
  await expect(committedTurns(page)).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();

  // the successful response replaces the pending state exactly once
  await expect(committedTurns(page)).toHaveCount(4);
  await expect(committedTurns(page).filter({ hasText: DELAYED })).toHaveCount(1);
  await expect(pending).toHaveCount(0);
  // the elapsed timer's element is gone with it — nothing keeps ticking
  await expect(page.getByTestId('pending-elapsed')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeEnabled();
});
