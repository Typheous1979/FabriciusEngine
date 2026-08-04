// MCU family→part resolution (#30 / M6). Network-free, fixtures-only: a Requirements object →
// recommend(), no LLM. Before this increment MCU_QUERIES resolved only esp32, so atmega328-arduino and
// rp2040 resolved to a null MCU — the part was absent from the BOM and the I²C bus (MCU-gated) stayed
// unwired (pullup-present "not met"), surfaced honestly via #17's coverage. This increment makes the two
// common non-ESP32 hobbyist families resolve to real parts, so a project on them produces a COMPLETE,
// WIRED artifact. Also pins the honest voltage story: a 3.3V RP2040 design is fully clean; a 5V Uno with
// 3.3V I²C peripherals surfaces a constraint-supply-rail violation — the multi-rail tension #22 owns,
// asserted as EXPECTED, not papered over (no fixture fudge, no tolerance change, no checks/ edit).

import { describe, it, expect } from 'vitest';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { applyRequirementsDefaults, DEFAULT_IO } from '../src/shared/models';

const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();

describe('MCU family resolution — non-ESP32 families resolve to real parts (was: null MCU coverage line)', () => {
  it('atmega328-arduino resolves to ARDUINO-UNO-R3 in the BOM (mcu component present, not a coverage line)', async () => {
    const req = applyRequirementsDefaults({ mcu: { family: 'atmega328-arduino' } });
    const result = await recommender.recommend(req, provider);

    const line = result.bom.lines.find((l) => l.mpn === 'ARDUINO-UNO-R3');
    expect(line?.role).toBe('microcontroller');
    expect(result.netlist.components.some((c) => c.kind === 'mcu')).toBe(true);
    // no longer surfaced as an unmet MCU (it resolves now)
    expect(result.coverage.some((c) => c.request.includes('atmega328-arduino'))).toBe(false);
  });

  it('rp2040 resolves to RASPBERRY-PI-PICO in the BOM', async () => {
    const req = applyRequirementsDefaults({ mcu: { family: 'rp2040' } });
    const result = await recommender.recommend(req, provider);

    expect(result.bom.lines.some((l) => l.mpn === 'RASPBERRY-PI-PICO')).toBe(true);
    expect(result.netlist.components.some((c) => c.kind === 'mcu')).toBe(true);
    expect(result.coverage.some((c) => c.request.includes('rp2040'))).toBe(false);
  });
});

describe('the #30 core proof — a resolved non-ESP32 MCU wires the I²C bus with pull-ups', () => {
  it('rp2040 + an I²C peripheral (OLED) wires the bus and satisfies pullup-present (was violated when MCU was null)', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'indicator-display',
      mcu: { family: 'rp2040' },
      functions: ['display-oled'],
      io: { ...DEFAULT_IO, i2c: 1 },
    });
    const result = await recommender.recommend(req, provider);

    // the MCU is the bus master and appears wired on the VCC rail
    expect(result.netlist.components.some((c) => c.kind === 'mcu')).toBe(true);
    // the bus is wired (one shared SDA/SCL pair) and the pull-ups are present
    expect(result.netlist.nets.some((n) => n.name === 'I2C1_SDA')).toBe(true);
    expect(result.netlist.nets.some((n) => n.name === 'I2C1_SCL')).toBe(true);
    expect(result.claims.find((c) => c.verifierId === 'pullup-present')?.status).toBe('satisfied');
  });
});

describe('voltage honesty — RP2040-clean vs Uno-tension, side by side (#22, flagged not resolved)', () => {
  it('RP2040 (3.3V) with 3.3V I²C peripherals on a 3.3V rail: constraint-supply-rail SATISFIED (clean)', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'indicator-display',
      // INTENT SHIFT (final operator review of PR #93): part-specific supply evidence requires
      // EXACT controller identity, so this "clean, satisfied" proof names the board it was always
      // about. Family-only designs are honestly unknown — tests/exact-identity-invariant.test.ts.
      mcu: { family: 'rp2040', part: 'RASPBERRY-PI-PICO' },
      supply: { railVolts: 3.3, source: 'usb' },
      functions: ['display-oled'],
      io: { ...DEFAULT_IO, i2c: 1 },
    });
    const result = await recommender.recommend(req, provider);
    expect(result.claims.find((c) => c.verifierId === 'constraint-supply-rail')?.status).toBe('satisfied');
  });

  it('Uno (5V) with a 3.3V I²C peripheral on a 5V rail: bus still wired (pullup satisfied) BUT supply-rail VIOLATED (the #22 tension)', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'indicator-display',
      mcu: { family: 'atmega328-arduino' },
      supply: { railVolts: 5, source: 'usb' },
      functions: ['display-oled'],
      io: { ...DEFAULT_IO, i2c: 1 },
    });
    const result = await recommender.recommend(req, provider);

    // the MCU resolves and the bus wires — the #30 goal holds regardless of the rail tension
    expect(result.bom.lines.some((l) => l.mpn === 'ARDUINO-UNO-R3')).toBe(true);
    expect(result.claims.find((c) => c.verifierId === 'pullup-present')?.status).toBe('satisfied');
    // the honest, EXPECTED multi-rail tension: a 3.3V module on a 5V rail is flagged, not silently accepted
    expect(result.claims.find((c) => c.verifierId === 'constraint-supply-rail')?.status).toBe('violated');
  });
});
