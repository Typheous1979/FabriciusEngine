// Scenario C — the operator's VALID power path (PR #90 shape): bounded four-AA source, the exact
// Keystone Electronics 2478 holder, the exact Traco Power TSR 1-2433 regulator, the ESP32's 3.3 V
// rail. Review shows the full chain, generation is enabled, and the result is Ready with the exact
// parts, the holder→regulator→rail wiring, and the current/thermal/battery ceiling still visible.

import { test, expect, REPLAY_URL, send, committedTurns } from './support';

const BRIEF =
  'Four alkaline AA cells, 4.8 to 6.2 volts, in a Keystone Electronics 2478 holder feeding a Traco Power TSR 1-2433 regulator that powers an ESP32-WROOM-32 at 3.3 volts, with one button.';

test('valid power path: full chain reviewed, Ready result with exact holder + regulator wiring', async ({
  page,
}) => {
  await page.goto(REPLAY_URL);
  await send(page, BRIEF);
  await expect(committedTurns(page).last()).toContainText('requirements review');

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();

  // the full chain, in the operator's format, with the exact resolved parts
  await expect(review).toContainText(
    /4\.8–6\.2 V source → Keystone Electronics 2478 holder → Traco Power TSR 1-2433 VIN → 3\.3 V rail/,
  );

  const generate = page.getByRole('button', { name: 'Confirm and generate' });
  await expect(generate).toBeEnabled();
  await generate.click();

  const result = page.locator('section[aria-label="Design result"]');
  await expect(result).toBeVisible();
  await expect(result.getByLabel('design status summary')).toContainText('Ready for review');

  // the exact holder and regulator appear as selected parts
  await expect(result).toContainText('2478');
  await expect(result).toContainText('TSR 1-2433');

  // the generated wiring: BT1.+ → VR1.VIN, VR1.VOUT → VCC, shared ground
  await result.getByText('Advanced technical details', { exact: true }).click();
  const nets = result.getByRole('list', { name: 'nets' });
  await expect(nets).toContainText('BT1.+');
  await expect(nets).toContainText('VR1.VIN');
  await expect(nets).toContainText('VR1.VOUT');
  await expect(nets).toContainText('VCC');
  await expect(nets).toContainText('GND');

  // voltage-only ceiling: current, thermal and battery-life limitations stay visible
  await expect(result).toContainText(
    'current draw, regulator thermal behavior, and battery life are not checked',
  );
});
