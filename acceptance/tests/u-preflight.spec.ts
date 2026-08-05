// CONVERSATIONAL PREFLIGHT in the browser (#94 slice 1) — scenarios U/V/W/X over the real stack.
//
// The point of each: the person experiences ONE continuous conversation. They are never bounced
// into Requirements Review and back, the design is never silently corrected, and review opens only
// when the deterministic assessment says the conversation has nothing left to contribute.

import { test, expect, REPLAY_URL, send, committedTurns } from './support';
import { READY_FOR_REVIEW_MESSAGE } from '../../src/modules/conversation/completion-judgment';

const U1 = "Four alkaline AA cells, 4.8 to 6.2 volts, straight to my ESP32's VDD pin. No regulator. That's everything.";
const U2 = 'No idea which one';
const V = 'Four alkaline AA cells, 4.8 to 6.2 volts, straight to the VDD pin of my ESP32-WROOM-32. No regulator. Done.';
const W = "Four alkaline AA cells, 4.8 to 6.2 volts, straight to the VDD pin of my Arduino Uno R3. No regulator. That's the whole project.";
const X =
  'Four alkaline AA cells, 4.8 to 6.2 volts, in a Keystone Electronics 2478 holder through a Traco Power TSR 1-2433 to my ESP32-WROOM-32 at 3.3 volts, with one button.';

test('U. conversation-resolvable preflight asks once, carries the answer, then opens review', async ({
  page,
}) => {
  await page.goto(REPLAY_URL);

  // the interviewer thinks it is done, but preflight holds the handoff for ONE question
  await send(page, U1);
  await expect(committedTurns(page).last()).toContainText('which exact ESP32 board or module are you using');
  await expect(committedTurns(page).filter({ hasText: READY_FOR_REVIEW_MESSAGE })).toHaveCount(0);
  // never bounced into review and back
  await expect(page.locator('section[aria-label="Requirements review"]')).toHaveCount(0);

  // the person cannot answer: the blocker is carried, not repeated
  await send(page, U2);
  await expect(committedTurns(page).last().locator('.fx-msg-body')).toHaveText(READY_FOR_REVIEW_MESSAGE);
  await expect(committedTurns(page).filter({ hasText: 'which exact ESP32 board' })).toHaveCount(1);

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();
  await expect(review.getByRole('list', { name: 'unresolved items' })).toContainText(
    'the exact board is not known',
  );
  await expect(page.getByRole('button', { name: 'Confirm and generate' })).toBeDisabled();
});

test('V. a design conflict is explained in the conversation, not handed to review', async ({ page }) => {
  await page.goto(REPLAY_URL);
  await send(page, V);

  const reply = committedTurns(page).last();
  await expect(reply).toContainText('cannot work as described');
  await expect(reply).toContainText('Which would you rather change');
  // no premature handoff, and nothing silently inserted or blessed
  await expect(committedTurns(page).filter({ hasText: READY_FOR_REVIEW_MESSAGE })).toHaveCount(0);
  const text = (await reply.textContent()) ?? '';
  expect(text).not.toMatch(/regulator will|I'?ll add|I have added|is safe|suitable|guaranteed/i);
  await expect(page.locator('section[aria-label="Requirements review"]')).toHaveCount(0);
});

test('W. a catalog gap opens review immediately — no interrogation loop', async ({ page }) => {
  await page.goto(REPLAY_URL);
  await send(page, W);

  // straight to the handoff: the person cannot supply catalog evidence, so they are not asked
  await expect(committedTurns(page).last().locator('.fx-msg-body')).toHaveText(READY_FOR_REVIEW_MESSAGE);

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();
  await expect(review.getByRole('list', { name: 'unresolved items' })).toContainText(
    'the catalog has no modeled power-input path for ARDUINO-UNO-R3',
  );
  await expect(page.getByRole('button', { name: 'Confirm and generate' })).toBeDisabled();
});

test('X. the proven path reaches review normally and generates', async ({ page }) => {
  await page.goto(REPLAY_URL);
  await send(page, X);
  await expect(committedTurns(page).last().locator('.fx-msg-body')).toHaveText(READY_FOR_REVIEW_MESSAGE);

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const generate = page.getByRole('button', { name: 'Confirm and generate' });
  await expect(generate).toBeEnabled();
  await generate.click();
  await expect(page.locator('section[aria-label="Design result"]')).toBeVisible();
});
