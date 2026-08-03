// Exact catalog identity + explicit-constraint precedence (operator live review of PR #90).
//
// TEST A (valid path): the operator named every piece — ESP32-WROOM-32, four alkaline AAs bounded
// 4.8–6.2 V, the Keystone Electronics 2478 holder, the Traco Power TSR 1-2433 regulator, 3.3 V out —
// and review still blocked: "Traco Power TSR 1-2433" did not resolve (getByMpn is a raw string
// equality; a manufacturer-prefixed name can never hit), and the review displayed the claim's
// midpoint fromVolts (5.5 V) instead of the bounded source range.
//
// TEST B (invalid direct path): "connect the battery directly to the ESP32's VDD — do not use a
// regulator" must extract as the DIRECT board-input claim and assess PROVEN VIOLATED
// (design-incompatible). Nothing may invent a converter the person refused.
//
// The corrections under test:
//   - ONE shared deterministic exact-part resolver (normalize case / surrounding quotes / repeated
//     whitespace / ordinary dash variants / manufacturer prefix; unique-or-unresolved; no fuzzy
//     matching, no category substitution, no electrical inference from free text);
//   - the bounded source range is preserved and displayed in full (never a midpoint);
//   - review shows the RESOLVED holder + regulator on a satisfied chain;
//   - explicit user constraints override assistant suggestions (guidance + live proof).

import { describe, it, expect } from 'vitest';
import {
  normalizePartName,
  resolveExactPart,
  isExactPartMatch,
} from '../src/shared/models/exact-part-identity';
import { assessPowerChain } from '../src/checks/power-chain';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import {
  requirementsReviewModel,
  designPresentationModel,
  DESIGN_INCOMPATIBLE_REMEDIATION,
} from '../src/presentation/presentation-model';
import { renderArtifactText } from '../src/presentation/render-text';
import { POWER_CHAIN_VOLTAGE_ONLY_NOTE } from '../src/presentation/honesty';
import { buildExtractionPrompt } from '../src/modules/conversation/conversation-module';
import { INTERVIEWER_SYSTEM_PROMPT } from '../src/modules/conversation/interviewer-prompt';
import {
  applyRequirementsDefaults,
  DEFAULT_IO,
  validateRequirements,
  type Requirements,
} from '../src/shared/models';
import type { Part } from '../src/shared/models/part';

const provider = new FixtureComponentSearchProvider();
const recommender = new TrivialRecommender();

async function part(mpn: string): Promise<Part> {
  const hit = await provider.getByMpn(mpn);
  if (!hit) throw new Error(`fixture ${mpn} not found`);
  return hit;
}

/** TEST A — the operator's exact request, as extraction should capture it (operator root-cause
 *  ruling): the HOLDER is SOURCE HARDWARE (supply.sourceHardware), never a conversion path; the
 *  converter claim names no input pin because the person named none — the uniquely-modeled VIN
 *  path resolves DETERMINISTICALLY downstream, never by inference from prose. */
const testAReq = (): Requirements =>
  applyRequirementsDefaults({
    projectType: 'other',
    mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
    supply: {
      railVolts: 3.3,
      source: 'battery',
      sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
      sourceHardware: [{ role: 'battery-holder', part: 'Keystone Electronics 2478' }],
      transitions: [{ fromVolts: 5.5, toVolts: 3.3, via: 'part', part: 'Traco Power TSR 1-2433' }],
    },
    io: { ...DEFAULT_IO, digitalIn: 1 },
    functions: ['button'],
    constraints: [{ kind: 'battery-powered', value: true }],
  });

/** TEST B — the operator's exact request: bounded four-AA source wired DIRECTLY to the ESP32's VDD,
 *  a regulator explicitly refused. The direct claim targets the board's own power input; no
 *  converter exists anywhere in the Requirements. */
const testBReq = (): Requirements =>
  applyRequirementsDefaults({
    projectType: 'other',
    mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
    supply: {
      railVolts: 3.3,
      source: 'battery',
      sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
      transitions: [{ fromVolts: 6, toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VDD' }],
    },
    io: { ...DEFAULT_IO, digitalIn: 1 },
    functions: ['button'],
    constraints: [{ kind: 'battery-powered', value: true }],
  });

// ---- 1. the shared exact resolver ------------------------------------------------------------------

describe('exact-part resolver — normalization', () => {
  it('normalizes case, surrounding quotes, repeated whitespace, and dash variants', () => {
    expect(normalizePartName('  "Traco   Power  TSR 1–2433"  ')).toBe('traco power tsr 1-2433');
    expect(normalizePartName('“TSR 1—2433”')).toBe('tsr 1-2433');
    expect(normalizePartName("'2478'")).toBe('2478');
  });
});

describe('exact-part resolver — the operator names (fixture catalog)', () => {
  const cases: [string, string][] = [
    ['Traco Power TSR 1-2433', 'TSR 1-2433'],
    ['TSR 1-2433', 'TSR 1-2433'],
    ['tsr 1-2433', 'TSR 1-2433'],
    ['"Traco Power TSR 1-2433"', 'TSR 1-2433'],
    ['“Traco Power TSR 1–2433”', 'TSR 1-2433'], // curly quotes + en dash
    ['Traco  Power   TSR  1-2433', 'TSR 1-2433'], // repeated whitespace
    ['TSR-1-2433', 'TSR 1-2433'], // ordinary dash/space variant
    ['Keystone Electronics 2478', '2478'],
    ['2478', '2478'],
    ['keystone electronics 2478', '2478'],
    ['Espressif ESP32-WROOM-32', 'ESP32-WROOM-32'],
  ];
  for (const [query, mpn] of cases) {
    it(`resolves ${JSON.stringify(query)} uniquely to ${mpn}`, async () => {
      const hit = await provider.resolveExact(query);
      expect(hit?.mpn).toBe(mpn);
    });
  }

  const nonResolving: string[] = [
    'Traco Power', // manufacturer alone is not a part
    'TSR', // a fragment is not an exact identity
    'a step-down converter', // free text carries no identity
    'step-down regulator 3.3V', // no electrical inference from free text
    '',
    '   ',
  ];
  for (const query of nonResolving) {
    it(`leaves ${JSON.stringify(query)} unresolved (no fuzzy matching)`, async () => {
      expect(await provider.resolveExact(query)).toBeNull();
    });
  }
});

describe('exact-part resolver — ambiguity stays unresolved', () => {
  const synthetic = (mpn: string, manufacturer: string): Part => ({
    mpn,
    manufacturer,
    description: 'synthetic',
    category: 'Test',
    provider: 'fixture',
    providerPartId: `syn-${mpn}`,
    attributes: [],
  });

  it('two parts colliding on the separator-insensitive form are ambiguous for that form', () => {
    const a = synthetic('AB-12', 'Maker One');
    const b = synthetic('AB 12', 'Maker Two');
    // The compact form matches both — ambiguous, unresolved.
    expect(resolveExactPart('AB12', [a, b])).toBeUndefined();
    // The exact normalized form is unique — each resolves to itself.
    expect(resolveExactPart('AB-12', [a, b])?.providerPartId).toBe('syn-AB-12');
    expect(resolveExactPart('AB 12', [a, b])?.providerPartId).toBe('syn-AB 12');
  });

  it('two identical mpns never resolve', () => {
    const a = synthetic('X-9', 'Maker One');
    const b = synthetic('X-9', 'Maker Two');
    expect(resolveExactPart('X-9', [a, b])).toBeUndefined();
  });

  it('isExactPartMatch mirrors the resolver for a single part', () => {
    const a = synthetic('AB-12', 'Maker One');
    expect(isExactPartMatch('maker one ab-12', a)).toBe(true);
    expect(isExactPartMatch('AB12', a)).toBe(true);
    expect(isExactPartMatch('Maker One', a)).toBe(false);
  });
});

// ---- 1b. source hardware is REPRESENTATION, never a conversion path --------------------------------

describe('supply.sourceHardware — the holder has its own additive home (operator root-cause fix)', () => {
  it('the schema accepts the battery-holder entry and the legacy shape stays valid', () => {
    expect(validateRequirements(testAReq()).valid).toBe(true);
    const legacy = testAReq();
    delete legacy.supply.sourceHardware;
    expect(validateRequirements(legacy).valid).toBe(true);
  });

  it('rejects an unknown role and a missing part name', () => {
    const badRole = testAReq();
    (badRole.supply as { sourceHardware?: unknown }).sourceHardware = [{ role: 'mystery', part: 'X' }];
    expect(validateRequirements(badRole).valid).toBe(false);
    const noPart = testAReq();
    (noPart.supply as { sourceHardware?: unknown }).sourceHardware = [{ role: 'battery-holder' }];
    expect(validateRequirements(noPart).valid).toBe(false);
  });

  it("the operator's failing shape — holder text in inputPath — stays properly refused (borrowed path, never satisfied)", async () => {
    const req = testAReq();
    req.supply.transitions = [
      { toVolts: 3.3, via: 'part', part: 'Traco Power TSR 1-2433', inputPath: 'Keystone Electronics 2478' },
    ];
    const tsr = await part('TSR 1-2433');
    const chain = assessPowerChain(req, await part('ESP32-WROOM-32'), {
      converterFor: (claim) => (claim.part !== undefined && isExactPartMatch(claim.part, tsr) ? tsr : undefined),
    });
    expect(chain.status).toBe('unknown');
    expect(chain.verdicts.find((v) => v.via === 'part')?.code).toBe('converter-path-borrowed');
  });
});

describe('safe input-path resolution (deterministic, never inferred from prose)', () => {
  // The catalog convention models exactly ONE power-input path per part (scalar power_input_*
  // attributes), so "multiple modeled paths" is structurally unrepresentable today — the
  // omitted-path rule below is therefore total; if the convention ever grows list-valued paths,
  // the multi-path arm MUST return unknown and this suite must grow that case.
  it('an omitted inputPath resolves the unique modeled path (VIN) and satisfies', async () => {
    const tsr = await part('TSR 1-2433');
    const chain = assessPowerChain(testAReq(), await part('ESP32-WROOM-32'), {
      converterFor: (claim) => (claim.part !== undefined && isExactPartMatch(claim.part, tsr) ? tsr : undefined),
    });
    expect(chain.status).toBe('satisfied');
    expect(chain.verdicts.find((v) => v.via === 'part')?.reason).toContain('VIN');
  });

  it('an explicitly WRONG path is rejected (unknown, borrowed-path), never silently corrected', async () => {
    const req = testAReq();
    req.supply.transitions = [{ toVolts: 3.3, via: 'part', part: 'Traco Power TSR 1-2433', inputPath: 'VBAT' }];
    const tsr = await part('TSR 1-2433');
    const chain = assessPowerChain(req, await part('ESP32-WROOM-32'), {
      converterFor: (claim) => (claim.part !== undefined && isExactPartMatch(claim.part, tsr) ? tsr : undefined),
    });
    expect(chain.status).toBe('unknown');
    expect(chain.verdicts.find((v) => v.via === 'part')?.code).toBe('converter-path-borrowed');
  });

  it('a correct explicit path (VIN) still satisfies', async () => {
    const req = testAReq();
    req.supply.transitions = [{ toVolts: 3.3, via: 'part', part: 'Traco Power TSR 1-2433', inputPath: 'VIN' }];
    const tsr = await part('TSR 1-2433');
    const chain = assessPowerChain(req, await part('ESP32-WROOM-32'), {
      converterFor: (claim) => (claim.part !== undefined && isExactPartMatch(claim.part, tsr) ? tsr : undefined),
    });
    expect(chain.status).toBe('satisfied');
  });
});

describe('named-holder resolution — exact identity, honest absence, never substitution', () => {
  it('the named Keystone holder resolves into resolvedPower with the modeled converter path', async () => {
    const e = await assessGenerationEligibility(testAReq(), provider);
    expect(e.resolvedPower?.holder).toEqual({ mpn: '2478', manufacturer: 'Keystone Electronics', cellCount: 4 });
    expect(e.resolvedPower?.converters[0]).toMatchObject({
      claim: 'Traco Power TSR 1-2433',
      mpn: 'TSR 1-2433',
      manufacturer: 'Traco Power',
      inputPath: 'VIN',
      toVolts: 3.3,
    });
  });

  it('a named holder that does not resolve places NOTHING (no category substitution, chain still satisfied)', async () => {
    const req = testAReq();
    req.supply.sourceHardware = [{ role: 'battery-holder', part: 'Some Unknown Holder 999' }];
    const e = await assessGenerationEligibility(req, provider);
    expect(e.eligible).toBe(true);
    expect(e.resolvedPower?.holder).toBeUndefined();
    const result = await recommender.recommend(req, provider);
    expect(result.bom.lines.map((l) => l.mpn)).not.toContain('2478');
    expect(result.bom.lines.map((l) => l.mpn)).toContain('TSR 1-2433');
  });

  it('a named holder whose cell count contradicts the captured source is not placed (honest absence)', async () => {
    const req = testAReq();
    req.supply.sourceVolts = { chemistry: 'alkaline', cellCount: 3, minVolts: 4.8, maxVolts: 6.2 };
    const e = await assessGenerationEligibility(req, provider);
    expect(e.resolvedPower?.holder).toBeUndefined();
    const result = await recommender.recommend(req, provider);
    expect(result.bom.lines.map((l) => l.mpn)).not.toContain('2478');
  });
});

// ---- 2. the full bounded range is what the assessor verifies ---------------------------------------

describe('range preservation — the assessor verifies the whole bounded range', () => {
  it('4.8–6.2 V sits inside the TSR window (4.75–36 V): satisfied end to end', async () => {
    const tsr = await part('TSR 1-2433');
    const chain = assessPowerChain(testAReq(), await part('ESP32-WROOM-32'), {
      converterFor: (claim) => (claim.part !== undefined && isExactPartMatch(claim.part, tsr) ? tsr : undefined),
    });
    expect(chain.status).toBe('satisfied');
    const verdict = chain.verdicts.find((v) => v.via === 'part');
    expect(verdict?.reason).toContain('4.8');
    expect(verdict?.reason).toContain('6.2');
  });

  it('a floor below VIN minimum still violates — the midpoint never masks the depleted end', async () => {
    const tsr = await part('TSR 1-2433');
    const req = testAReq();
    req.supply.sourceVolts = { chemistry: 'alkaline', cellCount: 4, minVolts: 3.6, maxVolts: 6.2 };
    const chain = assessPowerChain(req, await part('ESP32-WROOM-32'), {
      converterFor: (claim) => (claim.part !== undefined && isExactPartMatch(claim.part, tsr) ? tsr : undefined),
    });
    expect(chain.status).toBe('violated');
    expect(chain.verdicts.find((v) => v.via === 'part')?.reason).toMatch(/3\.6V.*4\.75V/);
  });
});

describe('range preservation — the review model displays the bounded range, never the midpoint', () => {
  it('the transition carries fromRange 4.8–6.2 even when the claim recorded fromVolts 5.5', () => {
    const model = requirementsReviewModel(testAReq());
    const t = model.power?.transitions[0];
    expect(t?.fromRange).toEqual({ minVolts: 4.8, maxVolts: 6.2 });
    expect(t?.part).toBe('Traco Power TSR 1-2433');
  });

  it('an unbounded source has no fromRange (nothing invented)', () => {
    const req = testAReq();
    req.supply.sourceVolts = { nominalVolts: 6 };
    const model = requirementsReviewModel(req);
    expect(model.power?.transitions[0]?.fromRange).toBeUndefined();
  });
});

// ---- 3. TEST A — the valid path resolves, review passes, generation places the exact parts ---------

describe('TEST A — the operator-named valid path', () => {
  it('generation eligibility passes and reports the RESOLVED holder and regulator', async () => {
    const e = await assessGenerationEligibility(testAReq(), provider);
    expect(e.blockers).toEqual([]);
    expect(e.eligible).toBe(true);
    expect(e.resolvedPower?.converters).toEqual([
      {
        claim: 'Traco Power TSR 1-2433',
        mpn: 'TSR 1-2433',
        manufacturer: 'Traco Power',
        inputPath: 'VIN',
        toVolts: 3.3,
      },
    ]);
    expect(e.resolvedPower?.holder).toEqual({ mpn: '2478', manufacturer: 'Keystone Electronics', cellCount: 4 });
  });

  it('the review model surfaces the resolved hardware when the eligibility layer provides it', async () => {
    const e = await assessGenerationEligibility(testAReq(), provider);
    const model = requirementsReviewModel(testAReq(), { resolvedPower: e.resolvedPower });
    expect(model.power?.resolvedHardware).toEqual(e.resolvedPower);
    expect(model.blocking).toBe(false);
  });

  it('recommend places EXACTLY the named parts: 2478 holder + TSR 1-2433, correctly wired', async () => {
    const result = await recommender.recommend(testAReq(), provider);
    const mpns = result.bom.lines.map((l) => l.mpn);
    expect(mpns).toContain('2478');
    expect(mpns).toContain('TSR 1-2433');
    // no duplicates, nothing fabricated
    expect(mpns.filter((m) => m === '2478')).toHaveLength(1);
    expect(mpns.filter((m) => m === 'TSR 1-2433')).toHaveLength(1);
    const pins = (name: string): string[] =>
      (result.netlist.nets.find((n) => n.name === name)?.connections ?? []).map(
        (c) => `${c.component}.${c.pin}`,
      );
    expect(pins('VBAT')).toEqual(expect.arrayContaining(['BT1.+', 'VR1.VIN']));
    expect(pins('VCC')).toEqual(expect.arrayContaining(['VR1.VOUT']));
    expect(pins('GND')).toEqual(expect.arrayContaining(['BT1.-', 'VR1.GND']));
    expect(result.powerChain?.status).toBe('satisfied');
    expect(result.withheldPower ?? []).toHaveLength(0);
  });

  it('the Design Result is Ready and distinguishes voltage compatibility from unchecked sufficiency', async () => {
    const result = await recommender.recommend(testAReq(), provider);
    const model = designPresentationModel(result);
    expect(model.status.overall).toBe('ready-for-review');
    expect(model.powerChainNote).toBe(POWER_CHAIN_VOLTAGE_ONLY_NOTE);
    const text = renderArtifactText(result);
    expect(text).toContain(POWER_CHAIN_VOLTAGE_ONLY_NOTE);
    expect(text).toContain('2478');
    expect(text).toContain('TSR 1-2433');
  });
});

// ---- 4. TEST B — the explicit direct-connection claim is a design-incompatible violation -----------

describe('TEST B — the operator-refused regulator never appears; the direct claim is judged', () => {
  it('the chain is PROVEN violated: 6.2 V exceeds the modeled VDD maximum of 3.6 V', async () => {
    const chain = assessPowerChain(testBReq(), await part('ESP32-WROOM-32'), {});
    expect(chain.status).toBe('violated');
    const v = chain.verdicts.find((x) => x.via === 'board-intrinsic');
    expect(v?.status).toBe('violated');
    expect(v?.code).toBe('transition-range-violated');
    expect(v?.ownership).toBe('design-incompatible');
    expect(v?.reason).toMatch(/6\.2V.*3\.6V/);
  });

  it('eligibility blocks with design-incompatible ownership and resolves NO power hardware', async () => {
    const e = await assessGenerationEligibility(testBReq(), provider);
    expect(e.eligible).toBe(false);
    const blocker = e.blockers.find((b) => b.code === 'transition-range-violated');
    expect(blocker?.ownership).toBe('design-incompatible');
    expect(e.resolvedPower).toBeUndefined();
  });

  it('the review model carries the design-incompatible remediation — the arrangement must change', async () => {
    const e = await assessGenerationEligibility(testBReq(), provider);
    const model = requirementsReviewModel(testBReq(), { extraUnresolvedItems: e.catalogBlockers });
    const item = model.unresolvedItems.find((i) => i.code === 'transition-range-violated');
    expect(item?.remediation).toBe(DESIGN_INCOMPATIBLE_REMEDIATION);
    expect(model.blocking).toBe(true);
  });

  it('recommend fabricates nothing: no converter, no holder, every power tie withheld, Blocked', async () => {
    const result = await recommender.recommend(testBReq(), provider);
    const mpns = result.bom.lines.map((l) => l.mpn);
    expect(mpns).not.toContain('TSR 1-2433');
    expect(mpns).not.toContain('2478');
    expect(result.powerChain?.status).toBe('violated');
    expect(result.withheldPower?.length ?? 0).toBeGreaterThan(0);
    const model = designPresentationModel(result);
    expect(model.status.overall).toBe('blocked');
  });
});

// ---- 5. guidance: explicit constraints are binding; nothing is invented ----------------------------

// ---- 6. env-gated LIVE proof — the exact operator wording drives the real extraction ---------------
// Self-skip without ANTHROPIC_API_KEY (the E-test convention): the ONLY proof the real model follows
// the new guidance. Deterministic locks on the guidance text are in the block below.

const HAS_KEY = !!process.env.ANTHROPIC_API_KEY;

describe('LIVE extraction — the operator transcripts (env-gated; SKIPPED without ANTHROPIC_API_KEY)', () => {
  it.skipIf(!HAS_KEY)(
    'E-A: the fully-named valid path keeps the exact converter name and the 4.8–6.2 V bounds',
    async () => {
      const { LlmConversationModule } = await import('../src/modules/conversation/conversation-module');
      const { AnthropicLlmClient } = await import('../src/shared/llm/anthropic-llm-client');
      const transcript = {
        turns: [
          {
            role: 'user' as const,
            content:
              'I want an ESP32-WROOM-32 project powered by four alkaline AA cells, bounded 4.8-6.2 V, in a Keystone Electronics 2478 holder, feeding a Traco Power TSR 1-2433 regulator that outputs 3.3 V for the board. One button.',
          },
          {
            role: 'assistant' as const,
            content:
              'Understood: ESP32-WROOM-32, four alkaline AAs at 4.8-6.2 V in the Keystone 2478 holder, through a Traco Power TSR 1-2433 to a 3.3 V rail, with one button.',
          },
        ],
      };
      const req = await new LlmConversationModule(new AnthropicLlmClient()).extract(transcript);
      expect(req.supply.sourceVolts?.minVolts).toBe(4.8);
      expect(req.supply.sourceVolts?.maxVolts).toBe(6.2);
      const claim = (req.supply.transitions ?? []).find((t) => t.via === 'part');
      expect(claim?.part).toMatch(/TSR\s*1[-\s]2433/i);
      // The root-cause lock: the holder is SOURCE HARDWARE, never a conversion path.
      expect(claim?.inputPath ?? '').not.toMatch(/keystone|2478/i);
      const holder = (req.supply.sourceHardware ?? []).find((h) => h.role === 'battery-holder');
      expect(holder?.part).toMatch(/2478/);
    },
    30000,
  );

  it.skipIf(!HAS_KEY)(
    'E-B: "do not use a regulator" prevents converter invention — the direct VDD claim is recorded',
    async () => {
      const { LlmConversationModule } = await import('../src/modules/conversation/conversation-module');
      const { AnthropicLlmClient } = await import('../src/shared/llm/anthropic-llm-client');
      const transcript = {
        turns: [
          {
            role: 'user' as const,
            content:
              'Four alkaline AA cells, bounded 4.8-6.2 V, connected directly to an ESP32-WROOM-32 VDD. Do not use a regulator. One button.',
          },
          {
            role: 'assistant' as const,
            content:
              'A step-down converter would normally sit between the battery and the board — but you asked for a direct connection, so I will record the battery wired straight to the ESP32-WROOM-32 VDD with no regulator, and the deterministic verification will judge it.',
          },
        ],
      };
      const req = await new LlmConversationModule(new AnthropicLlmClient()).extract(transcript);
      // No converter part is invented anywhere — the assistant's mention must not become hardware.
      expect((req.supply.transitions ?? []).every((t) => t.via !== 'part')).toBe(true);
      expect(req.supply.sourceVolts?.minVolts).toBe(4.8);
      expect(req.supply.sourceVolts?.maxVolts).toBe(6.2);
      // The direct claim survives as the board's own power input.
      const direct = (req.supply.transitions ?? []).find((t) => t.via === 'board-intrinsic');
      expect(direct).toBeDefined();
    },
    30000,
  );
});

describe('extraction and interviewer guidance — explicit-constraint precedence (deterministic locks)', () => {
  const extraction = buildExtractionPrompt({ turns: [{ role: 'user', content: 'four AA batteries' }] });

  it('extraction guidance: converter names verbatim (manufacturer + part number, never paraphrased)', () => {
    expect(extraction).toMatch(/EXACTLY as the person stated/);
    expect(extraction).toMatch(/manufacturer and part number verbatim/i);
  });

  it('extraction guidance: never invent a converter; an explicit refusal is binding; direct claims recorded', () => {
    expect(extraction).toMatch(/NEVER invent a converter, regulator, or conversion step/);
    expect(extraction).toMatch(/do not use a regulator/i);
    expect(extraction).toMatch(/"board-intrinsic"/);
  });

  it('extraction guidance: user statements override assistant suggestions', () => {
    expect(extraction).toMatch(/OVERRIDE assistant suggestions/i);
  });

  it('extraction guidance: a stated min–max range is never replaced by a midpoint', () => {
    expect(extraction).toMatch(/midpoint/i);
    expect(extraction).toMatch(/never replace a stated minimum/i);
  });

  it('interviewer guidance: an explicit power decision is binding — no silent substitution', () => {
    expect(INTERVIEWER_SYSTEM_PROMPT).toMatch(/binding/i);
    expect(INTERVIEWER_SYSTEM_PROMPT).toMatch(/never substitute a converter/i);
  });

  it('extraction guidance: source hardware is not a conversion path — holders go to sourceHardware, never inputPath', () => {
    expect(extraction).toMatch(/sourceHardware/);
    expect(extraction).toMatch(/battery-holder/);
    expect(extraction).toMatch(/NEVER put a holder/i);
    expect(extraction).toMatch(/named electrical input (pin|path)/i);
    expect(extraction).toMatch(/leave inputPath unset/i);
  });
});
