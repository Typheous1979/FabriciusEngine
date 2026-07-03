// Vocabulary honesty increment (#21 / M6). Network-free, fixtures-only: a Requirements object →
// recommend(), no LLM. Locks the three chartered behaviours:
//   - rtc + display-lcd are SERVED as real parts, template-only via the proven I²C bus seam (joinI2c) —
//     zero recommender-core change (the M5 data+template property).
//   - display-lcd never falls back to the OLED (the observed live substitution).
//   - addressable-led-strip is tag+category ONLY (no part until the multi-rail power model, #22): it
//     resolves to an HONEST coverage omission — never a wired indicator-LED substitute.
// Boundary: this covers the OBSERVED substitutions; an out-of-vocabulary peripheral (e.g. GPS) still
// mis-tags upstream — that class is #25, not closable here.

import { describe, it, expect } from 'vitest';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { applyRequirementsDefaults, DEFAULT_IO, validateRequirements } from '../src/shared/models';
import type { Requirements } from '../src/shared/models';

const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();

describe('rtc — served as a real part on the shared I²C bus (was: a coverage omission)', () => {
  it('DS3231-MOD lands in the BOM, its SDA joins the bus with the pull-ups, coverage is EMPTY', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'other',
      mcu: { family: 'esp32' },
      functions: ['rtc'],
      io: { ...DEFAULT_IO, i2c: 1 },
    });
    const result = await recommender.recommend(req, provider);

    const line = result.bom.lines.find((l) => l.mpn === 'DS3231-MOD');
    expect(line?.role).toBe('RTC module');
    // its SDA is ON the shared I2C1 bus net (MCU + device + pull-up bottom) — not a stub
    const rtcRef = result.netlist.components.find((c) => c.kind === 'rtc')?.ref ?? '';
    const sda = result.netlist.nets.find((n) => n.name === 'I2C1_SDA');
    expect(sda?.connections.some((c) => c.component === rtcRef && c.pin === 'SDA')).toBe(true);
    expect(result.claims.find((c) => c.verifierId === 'pullup-present')?.status).toBe('satisfied');
    expect(result.coverage).toEqual([]); // rtc is now SERVED — no omission line
  });
});

describe('display-lcd — served as a real LCD, never the OLED stand-in (the observed substitution)', () => {
  it('LCD1602-I2C lands in the BOM; OLED-096-I2C does NOT', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'indicator-display',
      mcu: { family: 'esp32' },
      functions: ['display-lcd'],
      io: { ...DEFAULT_IO, i2c: 1 },
    });
    const result = await recommender.recommend(req, provider);

    expect(result.bom.lines.some((l) => l.mpn === 'LCD1602-I2C')).toBe(true);
    expect(result.bom.lines.some((l) => l.mpn === 'OLED-096-I2C')).toBe(false); // no substitution
    expect(result.coverage).toEqual([]);
  });
});

describe('bus composition — rtc + lcd + oled share ONE I²C bus with ONE pull-up pair', () => {
  it('three I²C devices join a single I2C1_SDA/SCL pair; exactly two pull-up resistors', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'other',
      mcu: { family: 'esp32' },
      functions: ['rtc', 'display-lcd', 'display-oled'],
      io: { ...DEFAULT_IO, i2c: 1 },
    });
    const result = await recommender.recommend(req, provider);

    const sdaNets = result.netlist.nets.filter((n) => n.name.includes('SDA'));
    expect(sdaNets.length).toBe(1); // one shared bus, no per-device stubs
    // MCU SDA1 + 3 device SDA pins + the pull-up bottom = 5 connections on the one net
    expect(sdaNets[0].connections.length).toBe(5);
    expect(result.netlist.components.filter((c) => c.kind === 'resistor').length).toBe(2);
    expect(result.claims.find((c) => c.verifierId === 'pullup-present')?.status).toBe('satisfied');
  });
});

describe('addressable-led-strip — honest omission (tag + empty category; the part is gated on #22)', () => {
  it('no strip part, no indicator-LED substitute, and the in-vocabulary empty-category coverage line', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'indicator-display',
      mcu: { family: 'esp32' },
      functions: ['addressable-led-strip'],
    });
    const result = await recommender.recommend(req, provider);

    expect(result.bom.lines.some((l) => l.mpn === 'WP7113ID')).toBe(false); // the old LED substitute
    expect(result.netlist.components.some((c) => c.kind === 'led')).toBe(false);
    expect(result.coverage).toContainEqual({
      request: 'addressable-led-strip (function)',
      // the in-vocabulary-but-empty-category reason — distinct from the no-category-mapping reason
      reason: 'no part available in its category',
    });
  });
});

describe('schema — the extraction enum accepts the new tags and stays closed', () => {
  it('accepts display-lcd + addressable-led-strip; still rejects an unknown tag', () => {
    const ok = applyRequirementsDefaults({ functions: ['display-lcd', 'addressable-led-strip'] });
    expect(validateRequirements(ok).valid).toBe(true);
    const bad = { ...ok, functions: ['gps'] } as unknown as Requirements;
    expect(validateRequirements(bad).valid).toBe(false);
  });
});
