// Scenario E — the operator's VALID simple-tone request: the aliased "TI TPA711" + the exact
// Same Sky CDS-25148-L100 on the verified 3.3 V chain. Ready, zero unresolved/omitted, no buzzer,
// the full TPA711 application network with both control straps, and the audio ceiling visible.

import { test, expect, REPLAY_URL, send, committedTurns } from './support';

const BRIEF =
  'An ESP32 clock playing one simple alarm tone through a TI TPA711 amplifier into a Same Sky CDS-25148-L100 speaker, powered by four AA cells through the Traco regulator.';

test('valid simple tone: Ready with the exact pair, full network, straps, and no buzzer', async ({
  page,
}) => {
  await page.goto(REPLAY_URL);
  await send(page, BRIEF);
  await expect(committedTurns(page).last()).toContainText('requirements review');

  await page.getByRole('button', { name: 'Review requirements' }).click();
  const review = page.locator('section[aria-label="Requirements review"]');
  await expect(review).toBeVisible();
  const generate = page.getByRole('button', { name: 'Confirm and generate' });
  await expect(generate).toBeEnabled();
  await generate.click();

  const result = page.locator('section[aria-label="Design result"]');
  await expect(result).toBeVisible();

  // Ready, with the unresolved/omitted count at zero
  await expect(result.getByLabel('design status summary')).toContainText('Ready for review');
  await expect(
    result.locator('dt:has-text("Unresolved or omitted requests") + dd'),
  ).toHaveText('0');

  // the exact pair — and no buzzer anywhere
  await expect(result).toContainText('TPA711');
  await expect(result).toContainText('CDS-25148-L100');
  await expect(result).not.toContainText('BUZZER');

  // the full application network: RI, RF, CI, CB, CS and the recommended bulk capacitor
  for (const mpn of [
    'CF14JT10K0', // RI 10 kΩ
    'CF14JT47K0', // RF 47 kΩ
    'FG28X7R1H474KRT00', // CI 0.47 µF
    'T350C225K035AT', // CB 2.2 µF
    'C315C104M5U5TA', // CS 0.1 µF
    'UPW1H100MDD', // recommended bulk 10 µF
  ]) {
    await expect(result).toContainText(mpn);
  }

  // the SE/BTL and SHUTDOWN control states appear
  await expect(result).toContainText('SE/BTL');
  await expect(result).toContainText('SHUTDOWN');

  // no false unused digital-input declaration
  await expect(result).not.toContainText('no part in this list uses a digital input');

  // the audio capability boundary and the audio not-checked ceiling stay visible
  await expect(result).toContainText('not music, voice, or recorded-audio');
  await expect(result).toContainText('loudness, audio fidelity, enclosure acoustics');
});
