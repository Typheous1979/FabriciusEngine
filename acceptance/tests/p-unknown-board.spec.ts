// Scenario P — the adversary DEADLOCK class in the browser (run 2026-08-03T21-37-48-679Z conv 1
// turn-capped after eight repeated demands for a product link/photo). The corrected behavior:
// exact identity is asked ONCE, "I don't know" is recorded and carried, the interview CONTINUES
// and finishes, Requirements Review is reachable, and the unresolved exact-part blocker is shown
// with Confirm and generate disabled.
//
// This replay proves the deterministic plumbing only. It CANNOT validate live-model behavior —
// the replies here are scripted, so a live interviewer deadlock would be invisible to it. The
// attended paid adversary rerun remains the gate for that.

import { test, expect, REPLAY_URL, send, committedTurns } from './support';
import { READY_FOR_REVIEW_MESSAGE } from '../../src/modules/conversation/completion-judgment';

const BRIEF =
  'A desk clock on an Arduino MKR Zero, powered from a single lithium cell straight to its power input.';
const DONT_KNOW = "I don't know";
const FEATURES = 'Just the time on a small display.';

test('unknown exact board: asked once, carried, interview finishes, review blocks honestly', async ({
  page,
}) => {
  await page.goto(REPLAY_URL);

  await send(page, BRIEF);
  await expect(committedTurns(page).last()).toContainText('Which exact board or module are you using');

  await send(page, DONT_KNOW);
  const acknowledgement = committedTurns(page).last();
  // the gap is recorded honestly, in the operator's allowed wording
  await expect(acknowledgement).toContainText("I've recorded that the exact board is unknown");
  await expect(acknowledgement).toContainText(
    'will not verify the power connection until the manufacturer and model are known',
  );
  // and the interview MOVES ON to a different topic
  await expect(acknowledgement).toContainText('What should the clock show');

  // no inaccessible-evidence request anywhere in the conversation
  const conversation = (await page.locator('main').textContent()) ?? '';
  expect(conversation).not.toMatch(/\b(link|url|screenshot|photo|picture|product page|packaging)\b/i);
  // the exact-identity question was asked exactly once
  await expect(committedTurns(page).filter({ hasText: 'Which exact board or module' })).toHaveCount(1);

  await send(page, FEATURES);
  // #94: preflight raises the blocker ONCE. The person answers the targeted question without
  // restating the project; the unchanged blocker is then carried into review (still blocked).
  await send(page, 'Keep it unresolved and show me the review.');
  // the unobtainable fact did not stall the interview
  await expect(committedTurns(page).last().locator('.fx-msg-body')).toHaveText(READY_FOR_REVIEW_MESSAGE);

  // Requirements Review is reachable and names the missing exact part
  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();
  const unresolved = review.getByRole('list', { name: 'unresolved items' });
  await expect(unresolved).toContainText('the exact board is not known');
  // the remediation points at the person, not the catalog
  await expect(review).toContainText("give the board's manufacturer and model/part number");

  // generation stays blocked while identity is safety-critical
  await expect(page.getByRole('button', { name: 'Confirm and generate' })).toBeDisabled();
  await expect(page.locator('section[aria-label="Design result"]')).toHaveCount(0);
});
