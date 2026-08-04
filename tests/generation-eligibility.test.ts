// The GENERATION-ELIGIBILITY PREFLIGHT (operator finding, fourth pass): the conversation captured the
// battery correctly — four alkaline AAs, a bounded ~4.5–6.0 V, an ESP32, a claimed onboard 3.3 V
// conversion — extraction carried all of it, review showed none of it, and Confirm and generate was
// ENABLED because claim VERIFICATION only happened inside the recommender. The defence-in-depth
// worked; the pre-generation gate did not exist.
//
// The fix under test: ONE shared, deterministic, catalog-backed preflight
// (src/application/generation-eligibility.ts) that resolves the board part exactly as the recommender
// would (same exported resolver — no duplicate selection logic), runs the SAME assessPowerChain, and
// produces {eligible, blockers} WITHOUT constructing any design. Requirements Review, the web
// Confirm-and-generate control, and POST /api/generate all consume it; refusal uses the new typed
// `generation-blocked` code. No ESP32/alkaline/transcript special case exists anywhere.

// INTENT SHIFT (operator live review of PR #93): part-specific voltage limits now
// require EXACT identity — a family alone never resolves a module. This scenario has
// always been about this exact board, so it names it; family-only cases are covered
// by tests/power-exact-identity.test.ts.
import { describe, it, expect, vi } from 'vitest';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { resolveMcuPart } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { requirementsReviewModel } from '../src/presentation/presentation-model';
import {
  API_ERROR_CODES,
  SAFE_MESSAGES,
  initialContinuationState,
  isApiErrorCode,
} from '../src/api/contract';
import { handleExtract, handleGenerate, type ApiDeps, type ApiSessionDeps } from '../src/api/handlers';
import { applyRequirementsDefaults, DEFAULT_IO, type Requirements } from '../src/shared/models';
import type { RecommendationResult } from '../src/modules/recommend/recommender';

const provider = new FixtureComponentSearchProvider();

/** The EXACT captured shape from the operator's live run — nothing omitted this time. */
const espFourAa = (): Requirements =>
  applyRequirementsDefaults({
    projectType: 'other',
    mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
    supply: {
      railVolts: 3.3,
      source: 'battery',
      sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.5, maxVolts: 6.0 },
      transitions: [{ toVolts: 3.3, via: 'board-intrinsic' }],
    },
    io: { ...DEFAULT_IO, digitalIn: 1 },
    functions: ['button'],
    constraints: [{ kind: 'battery-powered', value: true }],
  });

/** The catalog-proven control: the Pico's VSYS path is modeled, the source is bounded inside it. */
const picoBounded = (): Requirements =>
  applyRequirementsDefaults({
    projectType: 'other',
    mcu: { family: 'rp2040', part: 'RASPBERRY-PI-PICO' },
    supply: {
      railVolts: 3.3,
      source: 'battery',
      sourceVolts: { chemistry: 'alkaline', cellCount: 3 },
      transitions: [{ toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VSYS' }],
    },
    io: { ...DEFAULT_IO, digitalIn: 1 },
    functions: ['button'],
    constraints: [{ kind: 'battery-powered', value: true }],
  });

const emptyResult: RecommendationResult = {
  bom: { lines: [] },
  netlist: { components: [], nets: [] },
  claims: [],
  coverage: [],
  unaccountedIo: [],
};

// ---- the preflight itself --------------------------------------------------------------------------

describe('assessGenerationEligibility — deterministic, catalog-backed, designs nothing', () => {
  it('EXACT SCENARIO: bounded four-AA source + claimed ESP32 conversion => PROVEN violated, blocked', async () => {
    // Intent-shift (power-source-hardware slice, flagged): the ESP32-WROOM-32 module now carries its
    // honest VDD path (3.0-3.6 V, Espressif datasheet), so the claimed conversion is PROVEN
    // incompatible — a STRONGER verdict than the old "no modeled path" unknown. Still blocked.
    const elig = await assessGenerationEligibility(espFourAa(), provider);
    expect(elig.eligible).toBe(false);
    const joined = elig.blockers.map((b) => b.message).join(' ');
    expect(joined).toContain('ESP32-WROOM-32');
    expect(joined).toMatch(/accepts at most 3\.6\s?V/i);
    expect(elig.blockers.some((b) => b.ownership === 'design-incompatible')).toBe(true);
  });

  it('the catalog-proven bounded transition IS eligible (Pico VSYS control)', async () => {
    const elig = await assessGenerationEligibility(picoBounded(), provider);
    expect(elig.eligible).toBe(true);
    expect(elig.blockers).toEqual([]);
  });

  it('requirements-only omissions still block (battery + rail, no source data at all)', async () => {
    const omitted = applyRequirementsDefaults({
      mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
      supply: { railVolts: 3.3, source: 'battery' },
      functions: ['button'],
      io: { ...DEFAULT_IO, digitalIn: 1 },
    });
    const elig = await assessGenerationEligibility(omitted, provider);
    expect(elig.eligible).toBe(false);
    expect(elig.blockers.map((b) => b.message).join(' ')).toMatch(/battery voltage range not established/i);
  });

  it('a legacy non-engaged, non-battery shape is eligible (USB demo/eval flows untouched)', async () => {
    const usb = applyRequirementsDefaults({
      mcu: { family: 'atmega328-arduino' },
      supply: { railVolts: 5, source: 'usb' },
      functions: ['button'],
      io: { ...DEFAULT_IO, digitalIn: 1 },
    });
    expect((await assessGenerationEligibility(usb, provider)).eligible).toBe(true);
  });

  it('resolves the board through the SAME exported resolver the recommender uses', async () => {
    const esp = await resolveMcuPart(espFourAa(), provider);
    expect(esp?.mpn).toBe('ESP32-WROOM-32');
    const pico = await resolveMcuPart(picoBounded(), provider);
    expect(pico?.mpn).toBe('RASPBERRY-PI-PICO');
  });
});

// ---- the shared contract code ----------------------------------------------------------------------

describe('the generation-blocked error code', () => {
  it('exists in the closed vocabulary with an authored safe message', () => {
    expect(isApiErrorCode('generation-blocked')).toBe(true);
    expect(API_ERROR_CODES).toContain('generation-blocked');
    expect(SAFE_MESSAGES['generation-blocked'].length).toBeGreaterThan(10);
  });
});

// ---- the API surfaces ------------------------------------------------------------------------------

function session(over: Partial<ApiSessionDeps> = {}): ApiSessionDeps {
  return {
    nextTurn: async () => 'reply',
    judge: async () => ({ done: false, sufficient: false }),
    extract: async () => espFourAa(),
    recommend: async () => emptyResult,
    eligibility: (req) => assessGenerationEligibility(req, provider),
    ...over,
  };
}

const deps = (over: Partial<ApiDeps> = {}): ApiDeps => ({
  model: 'fake-model-for-tests',
  keyConfigured: true,
  session: session(),
  ...over,
});

describe('handleExtract — the review model carries the catalog verdict', () => {
  it('embeds the unverified-conversion blocker into review.unresolved (blocking true)', async () => {
    const result = await handleExtract(deps(), {
      state: {
        ...initialContinuationState(),
        transcript: { turns: [{ role: 'user', content: 'four alkaline AAs, 4.5 to 6 volts, esp32' }] },
      },
    });
    const body = result.body as { ok: true; review: { unresolved: string[]; blocking: boolean } };
    expect(body.ok).toBe(true);
    expect(body.review.blocking).toBe(true);
    // intent-shift (flagged): the modeled VDD path upgrades the blocker to the proven violation
    expect(body.review.unresolved.join(' ')).toMatch(/accepts at most 3\.6\s?V/i);
  });

  it('displays the captured power facts: chemistry, cell count, bounded range, claimed mechanism, unverified', async () => {
    const model = requirementsReviewModel(espFourAa());
    expect(model.power).toBeDefined();
    expect(model.power?.source.chemistry).toBe('alkaline');
    expect(model.power?.source.cellCount).toBe(4);
    expect(model.power?.source.range).toMatchObject({ minVolts: 4.5, maxVolts: 6.0 });
    expect(model.power?.transitions).toHaveLength(1);
    expect(model.power?.transitions[0]?.toVolts).toBe(3.3);
    // Intent-shift (operator Test B, flagged): 'board-intrinsic' also covers a DIRECT feed into a
    // named board pin, so the label may not assert a regulator the person may have refused.
    expect(model.power?.transitions[0]?.mechanism).toMatch(/board's own power input/i);
    expect(model.power?.transitions[0]?.note).toMatch(/not .*verified|unverified/i);
  });

  it('a legacy shape carries NO power section (display unchanged)', () => {
    const legacy = applyRequirementsDefaults({
      supply: { railVolts: 5, source: 'usb' },
      functions: [],
    });
    expect(requirementsReviewModel(legacy).power).toBeUndefined();
  });
});

describe('POST /api/generate — recomputes eligibility, refuses without designing', () => {
  it('refuses the exact scenario with the typed generation-blocked code and NO design', async () => {
    const recommend = vi.fn(async () => emptyResult);
    const result = await handleGenerate(deps({ session: session({ recommend }) }), {
      requirements: espFourAa(),
      state: initialContinuationState(),
    });
    expect(result.body).toMatchObject({ ok: false, error: { code: 'generation-blocked' } });
    expect((result.body as { error: { message: string } }).error.message).toMatch(/accepts at most 3\.6\s?V/i);
    expect(result.body).not.toHaveProperty('design');
    expect(recommend).not.toHaveBeenCalled(); // no hidden design was constructed
  });

  it('the catalog-proven control generates normally', async () => {
    const result = await handleGenerate(deps({ session: session({ extract: async () => picoBounded() }) }), {
      requirements: picoBounded(),
      state: initialContinuationState(),
    });
    expect(result.body).toMatchObject({ ok: true });
    expect(result.body).toHaveProperty('design');
  });
});
