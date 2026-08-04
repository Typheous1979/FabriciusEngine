// DIRECT source-to-input representation (operator live review of PR #93). The live defect: "four
// alkaline AA cells, 4.8–6.2 V, connected directly to the Arduino's VDD with no regulator" was
// shown as a CONVERSION — "4.8–6.2 V → 5 V via the board's own power input through VDD" —
// inventing a mechanism and a destination rail the person never requested.
//
// Red-first proof of the correction:
//   - `supply.directInput` carries the claim additively: input path + refusal, nothing derived;
//   - no toVolts, no destination rail, and no onboard-conversion wording anywhere;
//   - the three deterministic ownership cases (unknown board / unmodeled path / modeled path);
//   - Arduino Uno (no modeled input path) → catalog-resolvable, blocked, nothing invented;
//   - ESP32-WROOM-32 (modeled VDD) → the same 6.2 V vs 3.6 V design-incompatible violation;
//   - the valid holder+regulator conversion path still reads as a conversion and stays Ready.

import { describe, it, expect } from 'vitest';
import { assessPowerChain, assessDirectInput, resolveSourceRange } from '../src/checks/power-chain';
import { normalizeDirectInput } from '../src/modules/conversation/conversation-module';
import { buildExtractionPrompt } from '../src/modules/conversation/conversation-module';
import { requirementsReviewModel } from '../src/presentation/presentation-model';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { applyRequirementsDefaults, validateRequirements, type Requirements } from '../src/shared/models';

const provider = new FixtureComponentSearchProvider();

/** The operator's exact scenario: four alkaline AAs straight to an Arduino's VDD, no regulator. */
const arduinoDirect = (): Requirements =>
  applyRequirementsDefaults({
    projectType: 'other',
    mcu: { family: 'atmega328-arduino', part: 'ARDUINO-UNO-R3' },
    supply: {
      railVolts: 5,
      source: 'battery',
      sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
      directInput: { inputPath: 'VDD', converterRefused: true },
    },
    io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
    functions: ['button'],
    constraints: [{ kind: 'battery-powered', value: true }],
  });

const esp32Direct = (): Requirements =>
  applyRequirementsDefaults({
    ...arduinoDirect(),
    mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
    supply: { ...arduinoDirect().supply, railVolts: 3.3 },
  });

// ---- 1. the additive representation ----------------------------------------------------------------

describe('supply.directInput — additive, and never a conversion', () => {
  it('validates, and legacy shapes without it stay valid', () => {
    expect(validateRequirements(arduinoDirect()).valid).toBe(true);
    const legacy = applyRequirementsDefaults({ supply: { railVolts: 5, source: 'usb' } });
    expect('directInput' in legacy.supply).toBe(false);
    expect(validateRequirements(legacy).valid).toBe(true);
  });

  it('carries NO toVolts, rail, or mechanism — the schema has nowhere to put one', () => {
    const req = arduinoDirect();
    expect(req.supply.directInput).toEqual({ inputPath: 'VDD', converterRefused: true });
    expect(req.supply.transitions ?? []).toEqual([]);
    const bad = {
      ...req,
      supply: { ...req.supply, directInput: { inputPath: 'VDD', toVolts: 5 } },
    } as unknown as Requirements;
    expect(validateRequirements(bad).valid).toBe(false);
  });
});

// ---- 2. extraction moves a direct claim out of transitions -----------------------------------------

describe('normalizeDirectInput — a direct claim never stays a transition', () => {
  const LIVE = 'Four alkaline AA cells, 4.8 to 6.2 volts, connected directly to the Arduino VDD with no regulator.';

  it('rewrites the live board-intrinsic claim into directInput, keeping path and refusal', () => {
    const fixed = normalizeDirectInput(
      {
        mcu: { family: 'atmega328-arduino' },
        supply: {
          railVolts: 5,
          source: 'battery',
          sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
          transitions: [{ fromVolts: 6, toVolts: 5, via: 'board-intrinsic', inputPath: 'VDD' }],
        },
      },
      LIVE,
    );
    expect(fixed.supply?.directInput).toEqual({ inputPath: 'VDD', converterRefused: true });
    expect(fixed.supply?.transitions).toBeUndefined();
  });

  it('leaves a genuine onboard-REGULATOR conversion alone (not every intrinsic claim is direct)', () => {
    const raw = {
      mcu: { family: 'esp32' as const },
      supply: {
        railVolts: 3.3,
        source: 'usb' as const,
        sourceVolts: { nominalVolts: 5 },
        transitions: [{ toVolts: 3.3, via: 'board-intrinsic' as const, inputPath: 'VBUS' }],
      },
    };
    const text = "The board's own regulator steps the 5 V USB down to 3.3 V for the logic.";
    expect(normalizeDirectInput(structuredClone(raw), text)).toEqual(raw);
  });

  it('the extraction prompt teaches directInput and bans expressing it as a transition', () => {
    const prompt = buildExtractionPrompt({ turns: [] });
    expect(prompt).toContain('supply.directInput');
    expect(prompt).toMatch(/A direct connection is NOT a conversion/);
    expect(prompt).toMatch(/no destination rail and no toVolts/i);
  });
});

// ---- 3. the three deterministic ownership cases ----------------------------------------------------

describe('assessDirectInput — ownership by what is actually missing', () => {
  const source = resolveSourceRange({ chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 });

  it('A. exact board unknown => conversation-resolvable, ask for manufacturer and model', () => {
    const v = assessDirectInput({ inputPath: 'VDD' }, undefined, source, 'the board');
    expect(v.status).toBe('unknown');
    expect(v.ownership).toBe('conversation-resolvable');
    expect(v.code).toBe('board-identity-unknown');
    expect(v.remediation).toMatch(/manufacturer and model/i);
    expect(v.reason).not.toMatch(/onboard|conversion|rail/i);
  });

  it('B. exact part known but input path unmodeled => catalog-resolvable, no invented conversion', async () => {
    const uno = await provider.getByMpn('ARDUINO-UNO-R3');
    const v = assessDirectInput({ inputPath: 'VDD' }, uno!, source, 'Arduino Uno');
    expect(v.status).toBe('unknown');
    expect(v.ownership).toBe('catalog-resolvable');
    expect(v.code).toBe('board-input-path-unmodeled');
    expect(v.reason).toMatch(/catalog has no modeled power-input path/i);
    expect(v.reason).not.toMatch(/onboard|regulator|rail/i);
  });

  it('C. modeled path => the complete source range decides (proven violation)', async () => {
    const esp = await provider.getByMpn('ESP32-WROOM-32');
    const v = assessDirectInput({ inputPath: 'VDD' }, esp!, source, 'ESP32-WROOM-32');
    expect(v.status).toBe('violated');
    expect(v.ownership).toBe('design-incompatible');
    expect(v.reason).toContain('the source can reach 6.2V but ESP32-WROOM-32 VDD accepts at most 3.6V');
  });

  it('C. modeled path => satisfied when the whole range is inside the accepted window', async () => {
    const esp = await provider.getByMpn('ESP32-WROOM-32');
    const inRange = resolveSourceRange({ minVolts: 3.2, maxVolts: 3.5 });
    const v = assessDirectInput({ inputPath: 'VDD' }, esp!, inRange, 'ESP32-WROOM-32');
    expect(v.status).toBe('satisfied');
  });

  it('C. modeled path => unknown when the range is not established', async () => {
    const esp = await provider.getByMpn('ESP32-WROOM-32');
    const v = assessDirectInput({ inputPath: 'VDD' }, esp!, resolveSourceRange({ nominalVolts: 3.3 }), 'ESP32');
    expect(v.status).toBe('unknown');
    expect(v.code).toBe('source-range-unbounded');
  });
});

// ---- 4. the operator's Arduino scenario, end to end ------------------------------------------------

describe('the Arduino operator scenario — direct input, never a 5 V conversion', () => {
  it('the chain reports a railless direct-input verdict and no rail-path condition', async () => {
    const uno = await provider.getByMpn('ARDUINO-UNO-R3');
    const chain = assessPowerChain(arduinoDirect(), uno ?? undefined);
    expect(chain.directInput?.inputPath).toBe('VDD');
    expect(chain.directInput?.ownership).toBe('catalog-resolvable');
    expect(chain.status).toBe('unknown');
    // no fabricated destination rail anywhere in the verdicts
    expect(chain.verdicts.some((v) => v.code === 'rail-path-undescribed')).toBe(false);
    expect(JSON.stringify(chain.verdicts)).not.toContain('board-intrinsic');
  });

  it('review displays the direct connection, not a conversion, and never a 5 V rail', () => {
    const model = requirementsReviewModel(arduinoDirect(), { yourWords: [] });
    expect(model.power?.directInput).toBeDefined();
    expect(model.power?.directInput?.sourceLabel).toBe('4.8–6.2 V battery power');
    expect(model.power?.directInput?.destination).toBe('ARDUINO-UNO-R3');
    expect(model.power?.directInput?.inputPath).toBe('VDD');
    expect(model.power?.directInput?.converterRefused).toBe(true);
    // the defect strings must be gone
    expect(model.power?.transitions).toEqual([]);
    const rendered = JSON.stringify(model.power);
    expect(rendered).not.toContain('5 V');
    expect(rendered).not.toMatch(/board's own power input/i);
    expect(rendered).not.toMatch(/regulator/i);
  });

  it('generation is blocked with the catalog-resolvable blocker, and nothing is placed', async () => {
    const eligibility = await assessGenerationEligibility(arduinoDirect(), provider);
    expect(eligibility.eligible).toBe(false);
    const blocker = eligibility.blockers.find((b) => b.code === 'board-input-path-unmodeled');
    expect(blocker?.ownership).toBe('catalog-resolvable');
    expect(blocker?.message).toMatch(/catalog has no modeled power-input path/i);
    // no regulator is invented for a person who refused one
    const result = await new TrivialRecommender().recommend(arduinoDirect(), provider);
    expect(result.bom.lines.some((l) => /TSR/i.test(l.mpn))).toBe(false);
    expect(result.netlist.nets.some((n) => n.name === 'VCC')).toBe(false);
  });
});

// ---- 5. controls: the modeled path and the valid conversion path stay exactly as they were --------

describe('controls — modeled ESP32 violation and the valid regulator path are unchanged', () => {
  it('ESP32-WROOM-32 direct VDD still produces the 6.2 V vs 3.6 V design-incompatible violation', async () => {
    const eligibility = await assessGenerationEligibility(esp32Direct(), provider);
    const blocker = eligibility.blockers.find((b) => b.ownership === 'design-incompatible');
    expect(blocker?.message).toContain(
      'the source can reach 6.2V but ESP32-WROOM-32 VDD accepts at most 3.6V',
    );
    expect(eligibility.eligible).toBe(false);
  });

  it('the valid holder + regulator conversion path is still a CONVERSION and still eligible', async () => {
    const valid = applyRequirementsDefaults({
      projectType: 'other',
      mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
      supply: {
        railVolts: 3.3,
        source: 'battery',
        sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
        sourceHardware: [{ role: 'battery-holder', part: 'Keystone Electronics 2478' }],
        transitions: [{ toVolts: 3.3, via: 'part', part: 'Traco Power TSR 1-2433' }],
      },
      io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
      functions: ['button'],
      constraints: [{ kind: 'battery-powered', value: true }],
    });
    const eligibility = await assessGenerationEligibility(valid, provider);
    expect(eligibility.eligible).toBe(true);
    const model = requirementsReviewModel(valid, { yourWords: [] });
    expect(model.power?.directInput).toBeUndefined();
    expect(model.power?.transitions).toHaveLength(1);
  });
});
