// Scenario A — the no-key local-live state, on the REAL production dependency builder over an empty
// environment. The runtime must identify itself as local-live, disable conversation controls with the
// reason visible, keep a typed draft unsent, issue NO turn request, and never fall back to the demo.

import { test, expect, NOKEY_URL, committedTurns } from './support';

test('no-key local-live: identified, disabled, draft unsent, no turn request, no demo fallback', async ({
  page,
  guard,
}) => {
  await page.goto(NOKEY_URL);

  // local-live is identified — the live banner, never the offline demonstration
  const banner = page.getByLabel('runtime mode');
  await expect(banner).toContainText('Local live engine — model');
  await expect(banner).toContainText('The local server has no provider key configured');
  await expect(banner).not.toContainText('Offline demonstration');

  // Send and Review requirements are disabled, with the concise reason beside them
  const send = page.getByRole('button', { name: 'Send', exact: true });
  const review = page.getByRole('button', { name: 'Review requirements' });
  await expect(send).toBeDisabled();
  await expect(review).toBeDisabled();
  await expect(
    page.getByText('Live conversation unavailable until the server has an API key.'),
  ).toBeVisible();

  // a typed draft remains unsent — in the input, not in any transcript, no pending bubble
  const draft = 'A doorbell that plays a chime when the button is pressed.';
  await page.getByLabel('Your message').fill(draft);
  await page.getByLabel('Your message').press('Enter');
  await expect(page.getByLabel('Your message')).toHaveValue(draft);
  await expect(committedTurns(page)).toHaveCount(0);
  await expect(page.getByTestId('pending-turn')).toHaveCount(0);

  // no API turn request occurred (capabilities is the only sanctioned call at this point)
  expect(guard.requestedUrls.filter((u) => u.includes('/api/turn'))).toEqual([]);
});
