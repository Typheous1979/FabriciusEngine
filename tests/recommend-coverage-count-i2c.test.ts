// Recommender defect fixes (surfaced by live CLI testing of a multi-peripheral clock). Network-free,
// fixtures-only: a Requirements object → recommend(), no LLM. Locks three behaviours and the cascade:
//   #1 coverage — a requested function/MCU with no catalog part is surfaced honestly, never silently dropped
//      or substituted (the substitution of an UNCOVERED tag is upstream/vocabulary and out of scope).
//   #2 count   — io counts drive an honest BOM aggregate (×N) with one wired representative.
//   #3/#4 I²C  — a declared bus gets exactly ONE pull-up pair regardless of io.i2c; the old per-io.i2c
//      multi-bus latent bug (dangling second bus) is gone.
//   #5 cascade — a null MCU (unmapped family) must never again silently disable a downstream subsystem:
//      the MCU is a coverage line, the I²C device still appears, and the missing pull-ups are FLAGGED.

import { describe, it, expect } from 'vitest';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { applyRequirementsDefaults, DEFAULT_IO } from '../src/shared/models';

const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();

describe('#1 coverage — unmatched function/MCU surfaces honestly, never silently dropped/substituted', () => {
  // NOTE (#21 vocabulary increment): this test originally used 'rtc' as its no-category-mapping tag;
  // rtc is now SERVED (fixture + category + template), so the probe tag became 'sd-storage'. The
  // assertion's INTENT is unchanged: a tag with NO category mapping surfaces as an honest coverage
  // line — the same select() branch, just exercised by a tag that is still unmapped.
  it('surfaces a non-ESP32 MCU family and an uncovered function (sd-storage), while a covered one is represented', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'actuator-control',
      mcu: { family: 'rp2040' }, // no MCU_QUERIES entry + no fixture → no MCU part
      functions: ['sd-storage', 'relay'], // sd-storage maps to nothing; relay maps + is templated
      io: { ...DEFAULT_IO, digitalOut: 1 },
    });
    const result = await recommender.recommend(req, provider);

    // both omissions surfaced, nothing silently dropped
    expect([...result.coverage.map((c) => c.request)].sort()).toEqual(
      ['microcontroller family rp2040', 'sd-storage (function)'].sort(),
    );
    // the covered function IS represented (and therefore NOT in coverage)
    expect(result.bom.lines.some((l) => l.mpn === 'RELAY-1CH-3V3-MOD')).toBe(true);
    // no silent substitution: an unavailable MCU family never quietly becomes the ESP32
    expect(result.bom.lines.some((l) => l.mpn === 'ESP32-WROOM-32')).toBe(false);
    expect(result.netlist.components.some((c) => c.kind === 'mcu')).toBe(false);
  });
});

describe('#2 count — honest aggregate (BOM ×N, one wired representative)', () => {
  it('three buttons (io.digitalIn:3) yield a BOM pushbutton ×3 with exactly one wired button', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'other',
      mcu: { family: 'esp32' },
      functions: ['button'],
      io: { ...DEFAULT_IO, digitalIn: 3 },
    });
    const result = await recommender.recommend(req, provider);

    const buttonLine = result.bom.lines.find((l) => l.role === 'pushbutton');
    expect(buttonLine?.quantity).toBe(3); // BOM shows the requested ×3
    expect(result.netlist.components.filter((c) => c.kind === 'button').length).toBe(1); // one representative wired
  });
});

describe('#3/#4 I²C — exactly one pull-up pair; the old per-io.i2c multi-bus bug is gone', () => {
  it('io.i2c >= 2 still produces ONE shared bus with ONE pull-up pair (no dangling second bus)', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'indicator-display',
      mcu: { family: 'esp32' },
      functions: ['display-oled'],
      io: { ...DEFAULT_IO, i2c: 2 }, // OLD CODE: two buses, two pull-up pairs (one dangling)
    });
    const result = await recommender.recommend(req, provider);

    // exactly one pull-up pair: one BOM line at quantity 2, and two resistor instances in the netlist
    const pullups = result.bom.lines.filter((l) => l.role === 'I²C bus pull-up');
    expect(pullups.length).toBe(1);
    expect(pullups[0].quantity).toBe(2);
    expect(result.netlist.components.filter((c) => c.kind === 'resistor').length).toBe(2);
    // exactly ONE bus (one SDA net + one SCL net) — the old code made I2C1_* AND I2C2_*
    expect(result.netlist.nets.filter((n) => n.name.includes('SDA')).length).toBe(1);
    expect(result.netlist.nets.filter((n) => n.name.includes('SCL')).length).toBe(1);
    // and the oracle is satisfied
    expect(result.claims.find((c) => c.verifierId === 'pullup-present')?.status).toBe('satisfied');
  });
});

describe('#5 cascade lock — a null MCU never silently disables the I²C subsystem with no trace', () => {
  it('atmega328-arduino + an I²C device: MCU surfaced as coverage, device still present, pull-ups flagged', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'indicator-display',
      mcu: { family: 'atmega328-arduino' }, // no fixture → mcu null (the linchpin)
      functions: ['display-oled'],
      io: { ...DEFAULT_IO, i2c: 1 },
    });
    const result = await recommender.recommend(req, provider);

    // (a) the null MCU is a coverage line — not a silent drop, not an ESP32 substitution
    expect(result.coverage.map((c) => c.request)).toContain('microcontroller family atmega328-arduino');
    expect(result.bom.lines.some((l) => l.mpn === 'ESP32-WROOM-32')).toBe(false);
    // (b) the I²C device still appears (never silently vanishes because the MCU was null)
    expect(result.bom.lines.some((l) => l.mpn === 'OLED-096-I2C')).toBe(true);
    // (c) the downstream consequence (no bus master ⇒ no pull-ups) is FLAGGED by the oracle, not silent
    expect(result.claims.find((c) => c.verifierId === 'pullup-present')?.status).toBe('violated');
  });
});
