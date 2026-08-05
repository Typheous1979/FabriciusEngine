// OPERATOR MANUAL-REVIEW CORRECTIONS (PR #95, four failed live paths), red-first.
//
// A. family-only ESP32 whose owner explicitly says the board is unknown;
// B. exact ESP32-WROOM-32 with 4.8–6.2 V straight to VDD — intercepted in CONVERSATION, not deferred;
// C. exact Arduino Uno R3 with an unmodeled VDD path — catalog-resolvable, no interrogation, no rail;
// D. Traco converter identity resolves from every spoken variant, unblocking the modeled Ready path;
// E. the review endpoint cannot be used to bypass a first-presentation blocker.

import { describe, it, expect } from 'vitest';
import { handleTurn, handleExtract, routePreflight, type ApiDeps } from '../src/api/handlers';
import { initialContinuationState, type ContinuationState } from '../src/api/contract';
import { assessPreflight } from '../src/application/preflight';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { normalizeDirectInput } from '../src/modules/conversation/conversation-module';
import {
  enforceAssurancePolicy,
  REVIEW_AUTHORITY_VIOLATION_CODE,
  UNRESOLVED_IDENTITY_SENTENCE,
} from '../src/application/electrical-assurance';
import { requirementsReviewModel } from '../src/presentation/presentation-model';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { resolveConverterClaims } from '../src/modules/recommend/trivial-recommender';
import { applyRequirementsDefaults, validateRequirements, type Requirements } from '../src/shared/models';
import { buildReplayArtifact, sanitizeDiagnosticPayload } from '../src/application/diagnostics';
import { replayPreflight } from '../src/application/preflight-replay';

const provider = new FixtureComponentSearchProvider();

const FOUR_AA = { chemistry: 'alkaline' as const, cellCount: 4, minVolts: 4.8, maxVolts: 6.2 };

const directTo = (mcu: Requirements['mcu']): Requirements =>
  applyRequirementsDefaults({
    projectType: 'other',
    mcu,
    supply: {
      source: 'battery',
      sourceVolts: FOUR_AA,
      directInput: { inputPath: 'VDD', converterRefused: true },
    },
    io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
    functions: ['button'],
    constraints: [{ kind: 'battery-powered', value: true }],
  });

function deps(over: Partial<ApiDeps['session']> = {}, reply = 'reply'): ApiDeps {
  return {
    model: 'stub',
    keyConfigured: true,
    session: {
      nextTurn: () => Promise.resolve(reply),
      judge: () => Promise.resolve({ done: false, sufficient: false }),
      extract: () => Promise.reject(new Error('unused')),
      recommend: () => Promise.reject(new Error('unused')),
      eligibility: (r) => assessGenerationEligibility(r, provider),
      ...over,
    } as ApiDeps['session'],
  };
}
const state = (over: Partial<ContinuationState> = {}): { state: ContinuationState } => ({
  state: {
    ...initialContinuationState(),
    transcript: { turns: [{ role: 'user', content: 'four AAs straight to VDD, no regulator' }] },
    ...over,
  },
});

// ---- D. converter identity ---------------------------------------------------------------------------

describe('D. the Traco converter resolves from every spoken variant', () => {
  const VARIANTS = ['Traco TSR 1-2433', 'Traco Power TSR 1-2433', 'TSR 1-2433', '"Traco TSR 1-2433"'];

  for (const claim of VARIANTS) {
    it(`resolves ${JSON.stringify(claim)} to the exact catalog part`, async () => {
      expect((await provider.resolveExact(claim))?.mpn).toBe('TSR 1-2433');
    });
  }

  it('the SHARED resolver used by eligibility/recommender resolves them too', async () => {
    for (const claim of VARIANTS) {
      const req = applyRequirementsDefaults({
        supply: { railVolts: 3.3, source: 'battery', transitions: [{ toVolts: 3.3, via: 'part', part: claim }] },
      });
      const resolved = await resolveConverterClaims(req, provider);
      expect([...resolved.values()].map((p) => p.mpn), claim).toContain('TSR 1-2433');
    }
  });

  it('still refuses a merely similar or invented converter', async () => {
    expect(await provider.resolveExact('Traco TSR 1-2450')).toBeNull();
    expect(await provider.resolveExact('a step-down converter')).toBeNull();
    expect(await provider.resolveExact('Traco')).toBeNull();
  });

  it('the operator Ready path is eligible end to end', async () => {
    const ready = applyRequirementsDefaults({
      projectType: 'other',
      mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
      supply: {
        railVolts: 3.3,
        source: 'battery',
        sourceVolts: FOUR_AA,
        sourceHardware: [{ role: 'battery-holder', part: 'Keystone 2478' }],
        transitions: [{ toVolts: 3.3, via: 'part', part: 'Traco TSR 1-2433' }],
      },
      io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
      functions: ['button'],
      constraints: [{ kind: 'battery-powered', value: true }],
    });
    const pre = await assessPreflight(ready, provider);
    expect(pre.status).toBe('ready');
    expect(pre.generationEligible).toBe(true);
    expect((await assessGenerationEligibility(ready, provider)).eligible).toBe(true);
  });
});

// ---- directInput normalization -----------------------------------------------------------------------

describe('directInput never regains a fabricated rail — whoever produced it', () => {
  const TEXT = 'Four alkaline AA cells, 4.8 to 6.2 volts, straight to my ESP32 VDD. No regulator.';

  it('the LIVE shape (extraction emits directInput ITSELF plus a derived rail) is normalized', () => {
    const fixed = normalizeDirectInput(
      {
        mcu: { family: 'esp32' },
        supply: {
          railVolts: 3.3,
          source: 'battery',
          sourceVolts: FOUR_AA,
          directInput: { inputPath: 'VDD', converterRefused: true },
        },
      },
      TEXT,
    );
    // ABSENCE, not a sentinel: `0` would assert a 0 V rail (operator ruling on PR #95)
    expect(Object.hasOwn(fixed.supply ?? {}, 'railVolts')).toBe(false);
    expect(fixed.supply?.railVolts).toBeUndefined();
    expect(fixed.supply?.directInput).toEqual({ inputPath: 'VDD', converterRefused: true });
    expect(Object.hasOwn(fixed.supply ?? {}, 'transitions')).toBe(false);
  });

  it('review shows the direct line and NO invented rail, for all three identity shapes', async () => {
    for (const [mcu, destination] of [
      [{ family: 'esp32' as const }, 'ESP32 board'],
      [{ family: 'esp32' as const, part: 'ESP32-WROOM-32' }, 'ESP32-WROOM-32'],
      [{ family: 'atmega328-arduino' as const, part: 'ARDUINO-UNO-R3' }, 'ARDUINO-UNO-R3'],
    ] as const) {
      const req = directTo(mcu);
      const eligibility = await assessGenerationEligibility(req, provider);
      const model = requirementsReviewModel(req, { yourWords: [], extraUnresolvedItems: eligibility.catalogBlockers });
      expect(model.power?.directInput?.destination).toBe(destination);
      expect(model.power?.directInput?.converterRefused).toBe(true);
      const text = JSON.stringify(model);
      expect(text, destination).not.toMatch(/3\.3 V rail|5 V rail/);
      expect(text, destination).not.toMatch(/no described or proven path supplies/i);
      expect(text, destination).not.toContain('Claimed conversion');
    }
  });
});

// ---- A/B/C: live routing ------------------------------------------------------------------------------

describe('A. explicitly unknown identity: recorded, never re-asked, never over-promised', () => {
  it('the false review-authority promise is replaced with the honest sentence', () => {
    const out = enforceAssurancePolicy('No problem — the requirements review will name it for you.');
    expect(out.violation?.code).toBe(REVIEW_AUTHORITY_VIOLATION_CODE);
    expect(out.text).toBe(UNRESOLVED_IDENTITY_SENTENCE);
    expect(out.text).toMatch(/remain an unresolved item/);
    expect(out.text).toMatch(/generation will stay blocked/);
  });

  it('truthful statements about the review survive', () => {
    const ok = 'The requirements review will list every unresolved item.';
    expect(enforceAssurancePolicy(ok).text).toBe(ok);
  });

  it('an exhausted identity topic permits review while generation stays blocked', async () => {
    const answered = [{ topic: 'exact board', kind: 'unresolved' as const, detail: 'does not know' }];
    const pre = await assessPreflight(directTo({ family: 'esp32' }), provider, answered);
    expect(pre.mayOfferReview).toBe(true);
    expect(pre.generationEligible).toBe(false);
    // no blocker MESSAGE reasons about a module the person never named (the remediation may cite
    // one as an example of what "manufacturer and model" looks like — illustration, not inference)
    expect(pre.blockers.map((b) => b.explanation).join(' ')).not.toContain('ESP32-WROOM-32');
  });
});

describe('B. a proven incompatibility is intercepted in CONVERSATION on the first turn', () => {
  it('preflight runs even when the judge has NOT declared completion', async () => {
    const pre = await assessPreflight(directTo({ family: 'esp32', part: 'ESP32-WROOM-32' }), provider);
    const result = await handleTurn(
      deps({ judge: () => Promise.resolve({ done: false, sufficient: false }), preflight: () => Promise.resolve(pre) },
        'The cells can reach 6.2V but that board accepts at most 3.6V — which would you rather change?'),
      state(),
    );
    const body = result.body as { reply: string; state: ContinuationState };
    // the conflict is raised NOW, not deferred to review
    expect(body.reply).toContain('6.2V');
    expect(body.reply).not.toMatch(/will be checked (later|in the review)/i);
    // and the handoff is withheld on this first presentation
    expect(body.state.mayOfferReview).toBe(false);
  });

  it('an unchanged follow-up permits blocked review without repeating the question', async () => {
    const pre = await assessPreflight(directTo({ family: 'esp32', part: 'ESP32-WROOM-32' }), provider);
    const first = await routePreflight(deps({ preflight: () => Promise.resolve(pre) }), { turns: [] }, [], {
      askedFingerprints: [],
      runs: 0,
    });
    expect(first.mayOfferReview).toBe(false);
    const second = await routePreflight(
      deps({ preflight: () => Promise.resolve(pre) }),
      { turns: [] },
      [],
      first.preflight,
    );
    expect(second.blocker).toBeUndefined();
    expect(second.mayOfferReview).toBe(true);
  });
});

describe('C. a catalog gap opens review immediately', () => {
  it('never withholds the handoff and never interrogates', async () => {
    const pre = await assessPreflight(directTo({ family: 'atmega328-arduino', part: 'ARDUINO-UNO-R3' }), provider);
    expect(pre.status).toBe('review-with-catalog-blockers');
    const routed = await routePreflight(deps({ preflight: () => Promise.resolve(pre) }), { turns: [] }, [], {
      askedFingerprints: [],
      runs: 0,
    });
    expect(routed.blocker).toBeUndefined();
    expect(routed.mayOfferReview).toBe(true);
    expect(pre.generationEligible).toBe(false);
  });
});

// ---- E. review bypass ---------------------------------------------------------------------------------

describe('E. the review endpoint cannot bypass a first-presentation blocker', () => {
  it('refuses to construct a review, and returns the deterministic routing instead', async () => {
    const pre = await assessPreflight(directTo({ family: 'esp32', part: 'ESP32-WROOM-32' }), provider);
    let extractCalled = false;
    const result = await handleExtract(
      deps({
        preflight: () => Promise.resolve(pre),
        extract: () => {
          extractCalled = true;
          return Promise.reject(new Error('review must not be constructed'));
        },
      }),
      state(),
    );
    expect(result.status).toBe(400);
    const body = result.body as { ok: false; error: { message: string }; state?: ContinuationState };
    expect(body.error.message).toMatch(/not available yet/i);
    expect(body.error.message).toContain('6.2V');
    expect(body.state?.mayOfferReview).toBe(false);
    expect(extractCalled, 'no review document may be constructed').toBe(false);
  });

  it('a browser claiming the handoff is permitted cannot force it', async () => {
    const pre = await assessPreflight(directTo({ family: 'esp32', part: 'ESP32-WROOM-32' }), provider);
    const result = await handleExtract(
      deps({ preflight: () => Promise.resolve(pre), extract: () => Promise.reject(new Error('must not run')) }),
      state({ mayOfferReview: true, readyForReview: true }),
    );
    expect(result.status).toBe(400);
  });

  it('a carried (already-asked) blocker DOES permit the review to open', async () => {
    const pre = await assessPreflight(directTo({ family: 'esp32', part: 'ESP32-WROOM-32' }), provider);
    const asked = pre.blockers[0].fingerprint;
    let extractCalled = false;
    await handleExtract(
      deps({
        preflight: () => Promise.resolve(pre),
        extract: () => {
          extractCalled = true;
          return Promise.reject(new Error('stop after the guard'));
        },
      }),
      state({ preflight: { askedFingerprints: [asked], runs: 1 } }),
    );
    expect(extractCalled, 'the guard must let a carried blocker through').toBe(true);
  });
});

// ---- railVolts ABSENCE, not a sentinel (operator ruling on PR #95) ---------------------------------

describe('a direct-input design declares NO rail — absence, never 0', () => {
  it('the canonical Requirements object has no railVolts own property (A/B/C)', async () => {
    for (const mcu of [
      { family: 'esp32' as const },
      { family: 'esp32' as const, part: 'ESP32-WROOM-32' },
      { family: 'atmega328-arduino' as const, part: 'ARDUINO-UNO-R3' },
    ]) {
      const req = directTo(mcu);
      expect(Object.hasOwn(req.supply, 'railVolts'), JSON.stringify(mcu)).toBe(false);
      expect(Object.hasOwn(req.supply, 'transitions'), JSON.stringify(mcu)).toBe(false);
      expect(req.supply.directInput).not.toHaveProperty('toVolts');
      // ...and the object still validates: absence is representable, not a schema violation
      expect(validateRequirements(req).valid).toBe(true);
      // JSON omits the property entirely — no consumer can read a 0 V rail
      expect(JSON.stringify(req)).not.toMatch(/"railVolts"/);
    }
  });

  it('B. the incompatibility derives from the SOURCE RANGE vs the exact VDD limits, not a rail', async () => {
    const eligibility = await assessGenerationEligibility(directTo({ family: 'esp32', part: 'ESP32-WROOM-32' }), provider);
    const blocker = eligibility.blockers.find((b) => b.ownership === 'design-incompatible');
    expect(blocker?.message).toContain('the source can reach 6.2V but ESP32-WROOM-32 VDD accepts at most 3.6V');
    expect(eligibility.blockers.map((b) => b.code)).not.toContain('rail-volts-unspecified');
    expect(eligibility.blockers.map((b) => b.code)).not.toContain('rail-path-undescribed');
  });

  it('E. an INDEPENDENTLY declared rail is preserved, never erased by the direct-input cleanup', () => {
    const fixed = normalizeDirectInput(
      {
        mcu: { family: 'esp32' },
        supply: {
          railVolts: 3.3,
          source: 'battery',
          sourceVolts: FOUR_AA,
          directInput: { inputPath: 'VDD', converterRefused: true },
        },
      },
      'I want a separate 3.3 V rail for the sensors, and the cells go straight to VDD with no regulator.',
    );
    expect(fixed.supply?.railVolts).toBe(3.3);
    expect(fixed.supply?.directInput?.inputPath).toBe('VDD');
  });

  it('F. absence survives the continuation round trip and the replay artifact', async () => {
    const req = directTo({ family: 'esp32', part: 'ESP32-WROOM-32' });
    const pre = await assessPreflight(req, provider);
    const artifact = buildReplayArtifact({
      runId: 'r', engineVersion: 'e', catalogFingerprint: 'c',
      requirements: req, decisions: [], status: pre.status, blockers: pre.blockers,
      mayOfferReview: pre.mayOfferReview, generationEligible: pre.generationEligible,
    });
    const onDisk = JSON.parse(JSON.stringify(sanitizeDiagnosticPayload(artifact))) as typeof artifact;
    expect(JSON.stringify(onDisk)).not.toMatch(/"railVolts"/);
    expect(Object.hasOwn(onDisk.requirements.supply, 'railVolts')).toBe(false);
    // and the replay reproduces the SAME verdict from the absent-rail shape
    const outcome = await replayPreflight(onDisk, provider);
    expect(outcome.ok).toBe(true);
  });

  it('D. a genuine conversion is untouched: it keeps its modeled output voltage', () => {
    const conversion = {
      mcu: { family: 'esp32' as const, part: 'ESP32-WROOM-32' },
      supply: {
        railVolts: 3.3,
        source: 'battery' as const,
        sourceVolts: FOUR_AA,
        sourceHardware: [{ role: 'battery-holder' as const, part: 'Keystone Electronics 2478' }],
        transitions: [{ toVolts: 3.3, via: 'part' as const, part: 'Traco TSR 1-2433' }],
      },
    };
    const after = normalizeDirectInput(structuredClone(conversion), 'four AAs through a Traco TSR 1-2433 to 3.3 V');
    expect(after).toEqual(conversion);
    expect(after.supply?.directInput).toBeUndefined();
    expect(after.supply?.transitions?.[0].toVolts).toBe(3.3);
  });
});
