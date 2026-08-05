// EXACT controller identity + direct-input rail leakage (operator live review of PR #93, round 2).
//
// Defect 1: the person said the exact ESP32 board was unknown, but review resolved the controller
// to ESP32-WROOM-32 (family fallback) and judged the arrangement against THAT module's VDD limits
// — inventing an identity and deciding a safety question about a board they may not own.
// Defect 2: direct-input designs still carried a derived rail (3.3 V for ESP32, 5 V for Arduino)
// and a phantom "no described path supplies the declared N V rail" blocker.
//
// Red-first proof, using the operator's three expected cases (A unknown ESP32, B exact Arduino Uno
// with an unmodeled path, C exact WROOM-32) plus the standing controls.

import { describe, it, expect } from 'vitest';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { resolveExactMcuPart, resolveMcuPart, TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { requirementsReviewModel } from '../src/presentation/presentation-model';
import { normalizeDirectInput } from '../src/modules/conversation/conversation-module';
import { INTERVIEWER_SYSTEM_PROMPT } from '../src/modules/conversation/interviewer-prompt';
import { applyRequirementsDefaults, type Requirements } from '../src/shared/models';

const provider = new FixtureComponentSearchProvider();

const directTo = (
  mcu: Requirements['mcu'],
  sourceVolts: Requirements['supply']['sourceVolts'],
): Requirements =>
  applyRequirementsDefaults({
    projectType: 'other',
    mcu,
    supply: {
      source: 'battery',
      sourceVolts,
      directInput: { inputPath: 'VDD', converterRefused: true },
    },
    io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
    functions: ['button'],
    constraints: [{ kind: 'battery-powered', value: true }],
  });

const FOUR_AA = { chemistry: 'alkaline' as const, cellCount: 4, minVolts: 4.8, maxVolts: 6.2 };
const TWO_AA = { chemistry: 'alkaline' as const, cellCount: 2, minVolts: 2.4, maxVolts: 3.2 };

// ---- 1. family is never exact identity -------------------------------------------------------------

describe('resolveExactMcuPart — a family never resolves a part', () => {
  it('family-only ESP32 resolves NOTHING (while the placement resolver still falls back)', async () => {
    const familyOnly = directTo({ family: 'esp32' }, FOUR_AA);
    expect(await resolveExactMcuPart(familyOnly, provider)).toBeNull();
    // the placement resolver keeps its declared family fallback — unchanged, and separate
    expect((await resolveMcuPart(familyOnly, provider))?.mpn).toBe('ESP32-WROOM-32');
  });

  it('an exactly named board still resolves (including the manufacturer-prefixed spelling)', async () => {
    expect(
      (await resolveExactMcuPart(directTo({ family: 'esp32', part: 'ESP32-WROOM-32' }, FOUR_AA), provider))?.mpn,
    ).toBe('ESP32-WROOM-32');
    expect(
      (await resolveExactMcuPart(directTo({ family: 'esp32', part: 'Espressif ESP32-WROOM-32' }, FOUR_AA), provider))
        ?.mpn,
    ).toBe('ESP32-WROOM-32');
  });
});

// ---- 2. case A — unknown ESP32 exact part -----------------------------------------------------------

describe('case A — unknown ESP32 exact part', () => {
  const req = () => directTo({ family: 'esp32' }, FOUR_AA);

  it('blocks on IDENTITY (conversation-resolvable), never on WROOM-32 limits', async () => {
    const eligibility = await assessGenerationEligibility(req(), provider);
    expect(eligibility.eligible).toBe(false);
    const codes = eligibility.blockers.map((b) => b.code);
    expect(codes).toContain('board-identity-unknown');
    // the WROOM-32-specific verdict must NOT appear for a board nobody named
    expect(codes).not.toContain('direct-input-range-violated');
    const identity = eligibility.blockers.find((b) => b.code === 'board-identity-unknown');
    expect(identity?.ownership).toBe('conversation-resolvable');
    expect(identity?.remediation).toMatch(/manufacturer and model/i);
    // the MESSAGE never reasons about a specific module (the remediation may cite one as an
    // example of what "manufacturer and model" looks like — that is illustration, not inference)
    expect(identity?.message).not.toContain('ESP32-WROOM-32');
    expect(eligibility.blockers.map((b) => b.message).join(' ')).not.toContain('ESP32-WROOM-32');
  });

  it('review shows the direct claim against the FAMILY, with no derived 3.3 V rail', async () => {
    const eligibility = await assessGenerationEligibility(req(), provider);
    const model = requirementsReviewModel(req(), {
      yourWords: [],
      extraUnresolvedItems: eligibility.catalogBlockers,
    });
    expect(model.power?.directInput?.destination).toBe('ESP32 board');
    expect(model.power?.directInput?.inputPath).toBe('VDD');
    expect(model.power?.directInput?.converterRefused).toBe(true);
    // no rail anywhere, and no phantom rail-coverage blocker
    expect(model.supply.railVolts).toBeUndefined();
    const text = JSON.stringify(model);
    expect(text).not.toContain('3.3 V rail');
    expect(text).not.toMatch(/no described or proven path supplies/i);
    expect(text).not.toContain('supply rail voltage not specified');
    expect(model.blocking).toBe(true);
  });
});

// ---- 3. case B — exact Arduino Uno with an unmodeled input path -------------------------------------

describe('case B — exact Arduino Uno R3, VDD path unmodeled', () => {
  const req = () => directTo({ family: 'atmega328-arduino', part: 'ARDUINO-UNO-R3' }, FOUR_AA);

  it('blocks catalog-resolvably, with no 5 V rail and no conversion wording', async () => {
    const eligibility = await assessGenerationEligibility(req(), provider);
    const blocker = eligibility.blockers.find((b) => b.code === 'board-input-path-unmodeled');
    expect(blocker?.ownership).toBe('catalog-resolvable');
    expect(eligibility.eligible).toBe(false);
    const model = requirementsReviewModel(req(), {
      yourWords: [],
      extraUnresolvedItems: eligibility.catalogBlockers,
    });
    const text = JSON.stringify(model);
    expect(text).not.toContain('5 V rail');
    expect(text).not.toMatch(/board's own power input|onboard/i);
    expect(text).not.toMatch(/no described or proven path supplies/i);
    expect(model.power?.directInput?.destination).toBe('ARDUINO-UNO-R3');
  });
});

// ---- 4. case C — the exact modeled board decides ----------------------------------------------------

describe('case C — exact ESP32-WROOM-32 against its modeled VDD 3.0–3.6 V', () => {
  it('four-AA direct VDD is design-incompatible on the UPPER bound', async () => {
    const eligibility = await assessGenerationEligibility(
      directTo({ family: 'esp32', part: 'ESP32-WROOM-32' }, FOUR_AA),
      provider,
    );
    const blocker = eligibility.blockers.find((b) => b.ownership === 'design-incompatible');
    expect(blocker?.message).toContain('the source can reach 6.2V but ESP32-WROOM-32 VDD accepts at most 3.6V');
    expect(eligibility.eligible).toBe(false);
  });

  it('two-AA direct VDD (2.4–3.2 V) is design-incompatible on the LOWER bound', async () => {
    const eligibility = await assessGenerationEligibility(
      directTo({ family: 'esp32', part: 'ESP32-WROOM-32' }, TWO_AA),
      provider,
    );
    const blocker = eligibility.blockers.find((b) => b.ownership === 'design-incompatible');
    expect(blocker?.message).toMatch(/the source can fall to 2\.4V, below the 3(\.0)?V minimum VDD accepts/);
    expect(eligibility.eligible).toBe(false);
    // neither arrangement is ever described as safe
    expect(JSON.stringify(eligibility.blockers)).not.toMatch(/\bsafe\b|\bsuitable\b|will work/i);
  });
});

// ---- 5. extraction: a direct claim leaves no rail behind --------------------------------------------

describe('normalizeDirectInput — the derived rail goes with the conversion', () => {
  const LIVE = 'Four alkaline AA cells, 4.8 to 6.2 volts, connected straight to the ESP32 VDD. Do not use a regulator.';

  it('clears a controller-logic-derived railVolts when the person never asked for a rail', () => {
    const fixed = normalizeDirectInput(
      {
        mcu: { family: 'esp32' },
        supply: {
          railVolts: 3.3,
          source: 'battery',
          sourceVolts: FOUR_AA,
          transitions: [{ toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VDD' }],
        },
      },
      LIVE,
    );
    // ABSENCE, never a 0 V sentinel (operator ruling on PR #95)
    expect(Object.hasOwn(fixed.supply ?? {}, 'railVolts')).toBe(false);
    expect(fixed.supply?.directInput).toEqual({ inputPath: 'VDD', converterRefused: true });
    expect(fixed.supply?.transitions).toBeUndefined();
  });

  it('keeps a rail the person actually asked for', () => {
    const fixed = normalizeDirectInput(
      {
        mcu: { family: 'esp32' },
        supply: {
          railVolts: 3.3,
          source: 'battery',
          sourceVolts: FOUR_AA,
          transitions: [{ toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VDD' }],
        },
      },
      'I want a 3.3 V rail, and the cells go straight to VDD with no regulator.',
    );
    expect(fixed.supply?.railVolts).toBe(3.3);
  });
});

// ---- 6. recommendation wording + standing controls --------------------------------------------------

describe('electrical recommendation governance and standing controls', () => {
  it('the interviewer may never call an arrangement safe on its own knowledge', () => {
    expect(INTERVIEWER_SYSTEM_PROMPT).toMatch(/NEVER describe an electrical arrangement as safe/i);
    expect(INTERVIEWER_SYSTEM_PROMPT).toMatch(/unverified proposal/i);
    expect(INTERVIEWER_SYSTEM_PROMPT).toMatch(/Knowing the FAMILY is not knowing the PART/);
  });

  it('nothing is placed and no regulator invented for any blocked direct arrangement', async () => {
    for (const req of [directTo({ family: 'esp32' }, FOUR_AA), directTo({ family: 'esp32', part: 'ESP32-WROOM-32' }, TWO_AA)]) {
      const result = await new TrivialRecommender().recommend(req, provider);
      expect(result.bom.lines.some((l) => /TSR/i.test(l.mpn))).toBe(false);
      expect(result.netlist.nets.some((n) => n.name === 'VCC')).toBe(false);
    }
  });

  it('the valid Keystone + Traco conversion path is still Ready', async () => {
    const valid = applyRequirementsDefaults({
      projectType: 'other',
      mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
      supply: {
        railVolts: 3.3,
        source: 'battery',
        sourceVolts: FOUR_AA,
        sourceHardware: [{ role: 'battery-holder', part: 'Keystone Electronics 2478' }],
        transitions: [{ toVolts: 3.3, via: 'part', part: 'Traco Power TSR 1-2433' }],
      },
      io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
      functions: ['button'],
      constraints: [{ kind: 'battery-powered', value: true }],
    });
    expect((await assessGenerationEligibility(valid, provider)).eligible).toBe(true);
  });
});
