// M4 increment 1: ComponentSearchProvider.searchByCategory — a structured category query that matches
// the CONTROLLED PartCategory (via partCategoryOf / CATEGORY_TO_ENUM), an EXACT enum match, not a
// substring on the raw category string. This is the capability that unblocks catalog-driven selection.

import { describe, it, expect } from 'vitest';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { partCategoryOf } from '../src/shared/models/part-category';

const provider = new FixtureComponentSearchProvider();
const mpns = (parts: { mpn: string }[]) => parts.map((p) => p.mpn).sort();

describe('searchByCategory — exact controlled-category match', () => {
  it('returns exactly the parts whose NORMALIZED category equals the query', async () => {
    // Intent-shift (audio application network, flagged): the resistor category now ALSO holds the
    // TPA711 gain-network values (10 kΩ RI, 47 kΩ RF) — returning all of them is the point of the
    // controlled category. firstInCategory order is fixture order, so the 220 Ω LED/pull-up
    // resistor stays the first hit (locked below by the selection suites).
    expect(mpns(await provider.searchByCategory('resistor'))).toEqual([
      'CF14JT10K0',
      'CF14JT220R',
      'CF14JT47K0',
    ]);
    expect(mpns(await provider.searchByCategory('temp-humidity-sensor'))).toEqual(['DHT22']);
    expect(mpns(await provider.searchByCategory('temperature-sensor'))).toEqual(['DS18B20']);
    // #30: the 'mcu' category now holds three boards (ESP32 via 'RF Microcontrollers'; the Uno + Pico via
    // 'Microcontrollers') — the query returns ALL of them, which is the point of the controlled category.
    expect(mpns(await provider.searchByCategory('mcu'))).toEqual([
      'ARDUINO-UNO-R3',
      'ESP32-WROOM-32',
      'RASPBERRY-PI-PICO',
    ]);
    expect(mpns(await provider.searchByCategory('led'))).toEqual(['WP7113ID']);
    expect(mpns(await provider.searchByCategory('relay'))).toEqual(['RELAY-1CH-3V3-MOD']);
    expect(mpns(await provider.searchByCategory('pushbutton'))).toEqual(['TS-1187A-B']);
    expect(mpns(await provider.searchByCategory('oled-display'))).toEqual(['OLED-096-I2C']);
  });

  it('is exact-enum, NOT a substring match (where free-text and the controlled query diverge)', async () => {
    // Free-text "temperature" substring-hits BOTH the temp+humidity part and the temperature-only part...
    expect(mpns(await provider.search('temperature'))).toEqual(['DHT22', 'DS18B20']);
    // ...but the controlled 'temperature-sensor' query returns ONLY the temperature-only sensor.
    expect(mpns(await provider.searchByCategory('temperature-sensor'))).toEqual(['DS18B20']);
    // And 'mcu' (enum) finds the MCU boards even though no raw category ("RF Microcontrollers" /
    // "Microcontrollers") contains the "mcu" substring — free-text "mcu" misses them all; the controlled
    // query returns every mcu-category part.
    expect(mpns(await provider.search('mcu'))).toEqual([]);
    expect(mpns(await provider.searchByCategory('mcu'))).toEqual([
      'ARDUINO-UNO-R3',
      'ESP32-WROOM-32',
      'RASPBERRY-PI-PICO',
    ]);
  });

  it('returns [] for a controlled category no fixture provides (not an error, not a substring guess)', async () => {
    expect(await provider.searchByCategory('humidity-sensor')).toEqual([]); // DHT22 is temp-humidity-sensor, not humidity-sensor
  });
});

describe('searchByCategory — relies on the build-time coverage invariant (no silent miss)', () => {
  it('EVERY fixture part normalizes to a controlled category (unmapped = build failure, not a silent miss)', async () => {
    // searchByCategory excludes any part whose raw category is unmapped (partCategoryOf -> undefined).
    // Its correctness (a real fixture is never silently missed for its category) therefore depends on
    // every fixture category being mapped — the same invariant tests/evals-part-category enforces as a
    // BUILD FAILURE. Re-assert it here at the search layer: no fixture normalizes to undefined.
    const all = await provider.search(''); // empty query returns the whole catalog
    expect(all.length).toBeGreaterThan(0);
    for (const part of all) {
      expect(
        partCategoryOf(part),
        `fixture ${part.mpn} category "${part.category}" is unmapped — would be silently missed; extend CATEGORY_TO_ENUM`,
      ).not.toBeUndefined();
    }
  });
});

describe('searchByCategory — additive: existing methods unchanged (regression)', () => {
  it('search(string) free-text behavior is unchanged', async () => {
    // Intent-shift (audio application network, flagged): free-text 'resistor' now substring-hits
    // the two new gain-network resistors AND the TPA711 (whose attribute labels name its gain
    // resistors) — the same documented free-text imprecision as the 'led' line below; selection is
    // category-driven and unaffected.
    expect(mpns(await provider.search('resistor'))).toEqual([
      'CF14JT10K0',
      'CF14JT220R',
      'CF14JT47K0',
      'TPA711',
    ]);
    // free-text 'led' now ALSO substring-hits 'OLED' (o-LED) — exactly the imprecision the controlled
    // searchByCategory('led') avoids (it returns only the real LED via exact 'LED Indication' -> 'led').
    // Intent-shift (audio slice, flagged): the ESP32 fixture's tone-signal evidence cites its "LED PWM"
    // peripheral (the datasheet's own name), so free-text 'led' now substring-hits it too — the same
    // documented free-text imprecision as the OLED line; selection is category-driven and unaffected.
    // (and the TPA711, whose modeled SHUTDOWN state meaning "amplifier enabLED" substring-matches)
    expect(mpns(await provider.search('led'))).toEqual([
      'ESP32-WROOM-32',
      'OLED-096-I2C',
      'TPA711',
      'WP7113ID',
    ]);
    expect(mpns(await provider.searchByCategory('led'))).toEqual(['WP7113ID']);
    // Fixture census: the empty query returns the WHOLE catalog. 8 → 10 (#21: LCD1602-I2C + DS3231-MOD)
    // → 12 (#30: ARDUINO-UNO-R3 + RASPBERRY-PI-PICO) → 16 (Increment C: EC11 + BUZZER-3V3-ACT +
    // HC-SR04 + MICROSD-SPI-MOD) → 20 (Increment D + power-source slice) → 22 (audio slice: TPA711 +
    // CDS-25148-L100) → 28 (TPA711 application network, consultant correction: CF14JT10K0 +
    // CF14JT47K0 + FG28X7R1H474KRT00 + T350C225K035AT + C315C104M5U5TA + UPW1H100MDD), all
    // append-only; the intent — "empty query returns everything, free-text behavior otherwise
    // unchanged" — is what the surrounding assertions lock.
    expect((await provider.search('')).length).toBe(28); // empty query returns all 28 fixtures
  });

  it('getByMpn is unchanged', async () => {
    expect((await provider.getByMpn('DHT22'))?.mpn).toBe('DHT22');
    expect(await provider.getByMpn('NONEXISTENT')).toBeNull();
  });
});
