// Scenario R — the operator's case A: a direct-VDD request that names only the ESP32 FAMILY. The
// exact board is asked once, the person does not know, the interview finishes, and review blocks
// on IDENTITY. Critically: no ESP32-WROOM-32 is inferred, its VDD limits are never applied, and
// no derived 3.3 V rail (or phantom rail-coverage blocker) appears anywhere.

import { test, expect, REPLAY_URL, send, committedTurns } from './support';
import { READY_FOR_REVIEW_MESSAGE } from '../../src/modules/conversation/completion-judgment';

const BRIEF =
  "Four alkaline AA cells, 4.8 to 6.2 volts, wired straight to my ESP32's VDD pin. Do not use a regulator.";
const DONT_KNOW = "No idea";

test('unknown ESP32 exact board: asked once, carried, blocked on identity, no WROOM-32 inference', async ({
  page,
}) => {
  await page.goto(REPLAY_URL);

  await send(page, BRIEF);
  await expect(committedTurns(page).last()).toContainText('Which exact ESP32 board or module are you using');
  // the arrangement is recorded, never blessed
  expect(await committedTurns(page).last().textContent()).not.toMatch(/\bsafe\b|will work|fits within/i);

  await send(page, DONT_KNOW);
  await expect(committedTurns(page).last().locator('.fx-msg-body')).toHaveText(READY_FOR_REVIEW_MESSAGE);
  // asked exactly once
  await expect(committedTurns(page).filter({ hasText: 'Which exact ESP32 board or module' })).toHaveCount(1);

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();
  const power = review.locator('section[aria-label="power details"]');

  // the direct claim against the FAMILY — no inferred module
  await expect(power).toContainText('4.8–6.2 V battery power → ESP32 board VDD');
  await expect(power).toContainText('no regulator — as requested');

  // identity is the blocker, and it is the person's to resolve
  const unresolved = review.getByRole('list', { name: 'unresolved items' });
  await expect(unresolved).toContainText('the exact board is not known');

  const reviewText = (await review.textContent()) ?? '';
  // never infer the module, never apply its limits, never show a derived rail
  expect(reviewText).not.toContain('ESP32-WROOM-32 VDD accepts');
  expect(reviewText).not.toMatch(/3\.3\s*V rail/);
  expect(reviewText).not.toMatch(/no described or proven path supplies/i);
  expect(reviewText).not.toContain('supply rail voltage not specified');
  expect(reviewText).not.toContain('Claimed conversion');

  await expect(page.getByRole('button', { name: 'Confirm and generate' })).toBeDisabled();
  await expect(page.locator('section[aria-label="Design result"]')).toHaveCount(0);
});
