// Power-chain feasibility (fix/power-chain-feasibility) — the deterministic backstop against the live
// operator finding: a Raspberry Pi Pico design on "four AA batteries, approximately 6 V" with a claimed
// onboard 6 V → 3.3 V conversion and a PAM8302 described on the 6 V source was ACCEPTED — no withheld
// power, "battery-feasible: met", no conversion hardware anywhere. The root defect: declared rails were
// axioms, an LLM-described regulator was treated as proof, and no part carried an accepted-INPUT range.
//
// The contract under test:
//   - a described conversion is a CLAIM; proof comes only from catalog capability data;
//   - a nominal voltage alone may prove `violated` (nominal > accepted max) but NEVER `satisfied`;
//   - satisfaction needs an explicit bounded range or a supported chemistry + cell count;
//   - board-intrinsic capability is pin/path-specific catalog DATA (one path's capability is never
//     borrowed by another), and requires evidence per the catalog conventions;
//   - a declared rail by itself is never evidence the rail exists;
//   - chain verdict = worst engaged verdict; review blocks; the recommender is defence in depth
//     (withheld ties + Blocked, never Ready);
//   - legacy Requirements (no sourceVolts / no transitions) keep byte-identical behaviour.
//
// Deterministic, offline, fixture-only. No Pico/PAM8302/AA special case exists in recommender logic —
// everything under test flows from schema + catalog attributes + the shared assessor.

// INTENT SHIFT (operator live review of PR #93): part-specific voltage limits now
// require EXACT identity — a family alone never resolves a module. This scenario has
// always been about this exact board, so it names it; family-only cases are covered
// by tests/power-exact-identity.test.ts.
import { describe, it, expect } from 'vitest';
import {
  applyRequirementsDefaults,
  validateRequirements,
  DEFAULT_IO,
  type Requirements,
} from '../src/shared/models';
import { BATTERY_CELL_RANGES } from '../src/shared/models/battery-chemistry';
import {
  assessPowerChain,
  boardPowerPath,
  powerChainEngaged,
  powerChainReviewUnresolved,
  resolveSourceRange,
} from '../src/checks/power-chain';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { requirementsReviewModel, designPresentationModel } from '../src/presentation/presentation-model';
import { CHECK_CONSTRAINT_BATTERY } from '../src/checks/constraint';
import { buildExtractionPrompt } from '../src/modules/conversation/conversation-module';
import { INTERVIEWER_SYSTEM_PROMPT } from '../src/modules/conversation/interviewer-prompt';
import type { Part } from '../src/shared/models/part';

const provider = new FixtureComponentSearchProvider();
const recommender = new TrivialRecommender();

async function picoPart(): Promise<Part> {
  const hits = await provider.search('rp2040');
  const pico = hits.find((p) => p.mpn === 'RASPBERRY-PI-PICO');
  if (!pico) throw new Error('fixture RASPBERRY-PI-PICO not found');
  return pico;
}

/** The EXACT live scenario, as the new schema represents it. */
const picoFourAa = (): Requirements =>
  applyRequirementsDefaults({
    projectType: 'other',
    mcu: { family: 'rp2040', part: 'RASPBERRY-PI-PICO' },
    supply: {
      railVolts: 3.3,
      source: 'battery',
      rails: [{ volts: 6 }, { volts: 3.3 }],
      sourceVolts: { nominalVolts: 6 },
      transitions: [{ toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VSYS' }],
    },
    io: { ...DEFAULT_IO, uart: 1, digitalIn: 1 },
    functions: ['gps', 'button'],
    constraints: [{ kind: 'battery-powered', value: true }],
    notes: 'Wall clock. PAM8302 amplifier described on the 6 V battery rail; not representable as a part.',
  });

/** The corrected/resolvable variant: chemistry + cell count bound the source inside VSYS range. */
const picoThreeAaBounded = (): Requirements =>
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

// ---- schema: additive shapes -----------------------------------------------------------------------

describe('additive Requirements shapes', () => {
  it('accepts sourceVolts and transitions, and keeps the legacy shape valid', () => {
    expect(validateRequirements(picoFourAa()).valid).toBe(true);
    expect(
      validateRequirements(
        applyRequirementsDefaults({ supply: { railVolts: 3.3, source: 'battery' }, functions: [] }),
      ).valid,
    ).toBe(true);
  });

  it('has NO verified flag anywhere in the transition shape — a claim cannot arrive pre-proven', () => {
    const req = picoFourAa();
    const serialized = JSON.stringify(req.supply.transitions);
    expect(serialized).not.toMatch(/verified/i);
    // and the schema itself offers no such property
    expect(JSON.stringify(validateRequirements(req))).not.toMatch(/verified/);
  });
});

// ---- source-range rule -----------------------------------------------------------------------------

describe('source range resolution', () => {
  it('nominal alone is never a bounded range', () => {
    const r = resolveSourceRange({ nominalVolts: 6 });
    expect(r.bounded).toBe(false);
  });

  it('an explicit min–max is bounded', () => {
    const r = resolveSourceRange({ minVolts: 3.2, maxVolts: 3.4 });
    expect(r.bounded).toBe(true);
    expect(r.minVolts).toBe(3.2);
    expect(r.maxVolts).toBe(3.4);
  });

  it('a supported chemistry + cell count derives a deterministic bounded range', () => {
    const r = resolveSourceRange({ chemistry: 'alkaline', cellCount: 4 });
    expect(r.bounded).toBe(true);
    expect(r.minVolts).toBeCloseTo(4 * BATTERY_CELL_RANGES.alkaline.minVolts);
    expect(r.maxVolts).toBeCloseTo(4 * BATTERY_CELL_RANGES.alkaline.maxVolts);
    // four fresh alkaline cells exceed the "6 V" nominal — the exact hazard the model must carry
    expect(r.maxVolts).toBeGreaterThan(6);
  });

  it('an unsupported chemistry yields no bounds', () => {
    expect(resolveSourceRange({ chemistry: 'unobtainium', cellCount: 2 }).bounded).toBe(false);
  });

  it('absent sourceVolts yields no bounds', () => {
    expect(resolveSourceRange(undefined).bounded).toBe(false);
  });
});

// ---- catalog capability: pin/path-specific -----------------------------------------------------------

describe('board power-path capability (catalog data)', () => {
  it('the Pico fixture declares its VSYS path with accepted range, output rail, and evidence', async () => {
    const path = boardPowerPath(await picoPart());
    expect(path).toBeDefined();
    expect(path?.path).toBe('VSYS');
    expect(path?.acceptedMinVolts).toBe(1.8);
    expect(path?.acceptedMaxVolts).toBe(5.5);
    expect(path?.outputRailVolts).toBe(3.3);
    expect(path?.evidence.length).toBeGreaterThan(10);
  });

  it('a part with no power-path attributes has NO capability — never a default one', async () => {
    // (the ESP32 module gained its honest VDD path in the power-source-hardware slice; the Uno-class
    // board remains capability-less and keeps this rule locked)
    const uno = await provider.getByMpn('ARDUINO-UNO-R3');
    expect(uno).toBeDefined();
    expect(boardPowerPath(uno as Part)).toBeUndefined();
  });
});

// ---- the shared assessor ---------------------------------------------------------------------------

describe('assessPowerChain — three-valued, fail-closed', () => {
  it('is engaged only by the NEW power-chain data, never by legacy shapes', () => {
    expect(powerChainEngaged(picoFourAa().supply)).toBe(true);
    expect(powerChainEngaged({ railVolts: 3.3, source: 'battery' })).toBe(false);
    expect(powerChainEngaged({ railVolts: 3.3, source: 'battery', rails: [{ volts: 5 }] })).toBe(false);
  });

  it('EXACT LIVE SCENARIO: the claimed 6 V source exceeds the proven VSYS maximum -> violated', async () => {
    const a = assessPowerChain(picoFourAa(), await picoPart());
    expect(a.engaged).toBe(true);
    expect(a.status).toBe('violated');
    const intrinsic = a.verdicts.find((v) => v.via === 'board-intrinsic');
    expect(intrinsic?.status).toBe('violated');
    expect(intrinsic?.reason).toMatch(/5\.5\s*V/);
    expect(intrinsic?.reason).toMatch(/6\s*V|6V/);
  });

  it('nominal alone can prove violated but NEVER satisfied', async () => {
    const pico = await picoPart();
    const nominalOnly = picoThreeAaBounded();
    nominalOnly.supply.sourceVolts = { nominalVolts: 4.5 }; // 3×AA nominal, in-range but unbounded
    const a = assessPowerChain(nominalOnly, pico);
    expect(a.status).toBe('unknown');
    expect(a.verdicts.find((v) => v.via === 'board-intrinsic')?.status).toBe('unknown');
  });

  it('an explicit bounded range through the exact modeled path IS satisfied', async () => {
    const a = assessPowerChain(picoThreeAaBounded(), await picoPart());
    expect(a.status).toBe('satisfied');
  });

  it('a claim naming a DIFFERENT input path cannot borrow the modeled path\'s capability', async () => {
    const req = picoThreeAaBounded();
    req.supply.transitions = [{ toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VBUS' }];
    const a = assessPowerChain(req, await picoPart());
    expect(a.status).toBe('unknown');
    expect(a.verdicts.find((v) => v.via === 'board-intrinsic')?.reason).toMatch(/VBUS/);
    expect(a.verdicts.find((v) => v.via === 'board-intrinsic')?.reason).toMatch(/VSYS/);
  });

  it('a board with NO modeled capability yields unknown, not an approximation', async () => {
    const a = assessPowerChain(picoThreeAaBounded(), undefined);
    expect(a.status).toBe('unknown');
  });

  it('a declared rail with no proven transition is unknown — a rail is never its own evidence', async () => {
    const req = picoThreeAaBounded();
    req.supply.rails = [{ volts: 9 }];
    const a = assessPowerChain(req, await picoPart());
    expect(a.status).toBe('unknown'); // worst engaged verdict: the unproven 9 V rail
    const nine = a.verdicts.find((v) => v.toVolts === 9);
    expect(nine?.status).toBe('unknown');
  });

  it('a via:part claim naming an unrepresented converter (PAM8302-style) is unknown, never fabricated', async () => {
    const req = picoThreeAaBounded();
    req.supply.transitions = [
      { toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VSYS' },
      { toVolts: 6, via: 'part', part: 'PAM8302' },
    ];
    req.supply.rails = [{ volts: 6 }];
    const a = assessPowerChain(req, await picoPart());
    const partClaim = a.verdicts.find((v) => v.via === 'part');
    expect(partClaim?.status).toBe('unknown');
    expect(partClaim?.reason).toMatch(/claim/i);
    expect(a.status).toBe('unknown');
  });

  it('a bounded source directly supplies a matching rail: satisfied', async () => {
    const direct = applyRequirementsDefaults({
      mcu: { family: 'rp2040', part: 'RASPBERRY-PI-PICO' },
      supply: {
        railVolts: 3.3,
        source: 'battery',
        sourceVolts: { minVolts: 3.2, maxVolts: 3.4 },
      },
      functions: [],
    });
    const a = assessPowerChain(direct, await picoPart());
    expect(a.status).toBe('satisfied');
    expect(a.verdicts[0]?.via).toBe('direct');
  });

  it('USB 5 V with an explicit bounded range directly supplies a 5 V rail: satisfied', async () => {
    const usb = applyRequirementsDefaults({
      mcu: { family: 'atmega328-arduino' },
      supply: {
        railVolts: 5,
        source: 'usb',
        sourceVolts: { nominalVolts: 5, minVolts: 4.75, maxVolts: 5.25 },
      },
      functions: [],
    });
    const a = assessPowerChain(usb, undefined);
    expect(a.status).toBe('satisfied');
  });
});

// ---- review gating ---------------------------------------------------------------------------------

describe('Requirements Review blocks the engaged, unproven chain', () => {
  it('the live scenario blocks at review: the source range is not established', () => {
    const model = requirementsReviewModel(picoFourAa());
    expect(model.blocking).toBe(true);
    expect(model.unresolved.join(' ')).toMatch(/range|chemistry|cell/i);
  });

  it('a rail with no described path blocks at review', () => {
    const req = picoThreeAaBounded();
    req.supply.rails = [{ volts: 9 }];
    const model = requirementsReviewModel(req);
    expect(model.blocking).toBe(true);
    expect(model.unresolved.join(' ')).toMatch(/9\s*V/);
  });

  it('a bounded source with a described conversion for every rail does NOT block review', () => {
    const model = requirementsReviewModel(picoThreeAaBounded());
    expect(model.blocking).toBe(false);
  });

  it('powerChainReviewUnresolved is silent for non-battery legacy shapes', () => {
    expect(powerChainReviewUnresolved({ railVolts: 5, source: 'usb' })).toEqual([]);
    expect(powerChainReviewUnresolved({ railVolts: 3.3, source: 'unspecified' })).toEqual([]);
  });

  it('a battery-powered design with a downstream rail requires a bounded source EVEN when extraction omitted the fields', () => {
    // Blocker 3 (ESP32/four-AA second face): an extraction that drops the discussed battery facts is
    // INCOMPLETE — review blocks instead of silently proceeding on "battery, 3.3 V".
    const lines = powerChainReviewUnresolved({ railVolts: 3.3, source: 'battery' });
    expect(lines.join(' ')).toMatch(/battery voltage range not established/i);
    expect(lines.join(' ')).toMatch(/chemistry and cell count/i);
  });
});

// ---- recommender defence in depth ------------------------------------------------------------------

describe('recommend(): defence in depth even when review gating is bypassed', () => {
  it('EXACT LIVE SCENARIO: withholds power, reports the chain violated, and presents Blocked', async () => {
    const result = await recommender.recommend(picoFourAa(), provider);

    // The chain verdict rides the result.
    expect(result.powerChain?.status).toBe('violated');

    // No unsafe source-to-part connection: every direct power tie is withheld, so no VCC net remains.
    expect(result.netlist.nets.find((n) => n.name === 'VCC')).toBeUndefined();
    expect(result.withheldPower?.length ?? 0).toBeGreaterThan(0);
    const mcuWithheld = result.withheldPower?.find((w) => w.destComponent === 'U1');
    expect(mcuWithheld?.status).toBe('violated');

    // Novice-visible blocking: the presentation is Blocked, never Ready, with a power-chain action.
    const design = designPresentationModel(result);
    expect(design.status.overall).toBe('blocked');
    expect(design.status.label).toBe('Blocked');
    expect(design.requiredActions.length).toBeGreaterThan(0);
    expect(design.requiredActions.map((a) => a.what).join(' ')).toMatch(/power/i);
  });

  it('never emits "battery-feasible" on an engaged chain — the claim wording is corrected', async () => {
    const violated = await recommender.recommend(picoFourAa(), provider);
    expect(JSON.stringify(violated.claims)).not.toContain('battery-feasible');
    const battery = violated.claims.find((c) => c.verifierId === CHECK_CONSTRAINT_BATTERY);
    expect(battery?.status).toBe('violated');

    const proven = await recommender.recommend(picoThreeAaBounded(), provider);
    expect(JSON.stringify(proven.claims)).not.toContain('battery-feasible');
    const provenBattery = proven.claims.find((c) => c.verifierId === CHECK_CONSTRAINT_BATTERY);
    expect(provenBattery?.status).toBe('satisfied');
  });

  it('the proven bounded scenario stays Ready with its power ties emitted', async () => {
    const result = await recommender.recommend(picoThreeAaBounded(), provider);
    expect(result.powerChain?.status).toBe('satisfied');
    expect(result.netlist.nets.find((n) => n.name === 'VCC')).toBeDefined();
    expect(designPresentationModel(result).status.overall).not.toBe('blocked');
  });
});

// ---- legacy / eval compatibility -------------------------------------------------------------------

describe('legacy behaviour is byte-identical when no power-chain data is present', () => {
  const legacyBattery = (): Requirements =>
    applyRequirementsDefaults({
      mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
      supply: { railVolts: 3.3, source: 'battery' },
      io: { ...DEFAULT_IO, digitalIn: 1 },
      functions: ['button'],
      constraints: [{ kind: 'battery-powered', value: true }],
    });

  it('constraint-battery keeps the EXACT legacy wording on a legacy shape', async () => {
    const result = await recommender.recommend(legacyBattery(), provider);
    const battery = result.claims.find((c) => c.verifierId === CHECK_CONSTRAINT_BATTERY);
    expect(battery?.status).toBe('satisfied');
    expect(battery?.scope).toBe('defined 3.3V rail is battery-feasible');
  });

  it('a legacy result carries NO powerChain field at all (serialization unchanged)', async () => {
    const result = await recommender.recommend(legacyBattery(), provider);
    expect('powerChain' in result).toBe(false);
    expect(designPresentationModel(result).status.overall).not.toBe('blocked');
  });

  it('legacy NON-battery review gains no power-chain unresolved lines; legacy BATTERY review now blocks', () => {
    // Operator ruling (the ESP32/four-AA finding): a battery+rail review without a bounded source is
    // an incomplete extraction — it blocks. Non-battery legacy reviews stay untouched, and the
    // recommender/eval path is unaffected either way (checks stay engagement-gated).
    const usb = applyRequirementsDefaults({
      mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
      supply: { railVolts: 3.3, source: 'usb' },
      io: { ...DEFAULT_IO, digitalIn: 1 },
      functions: ['button'],
    });
    expect(requirementsReviewModel(usb).unresolved.join(' ')).not.toMatch(/chemistry|conversion|power chain|battery/i);
    const batteryModel = requirementsReviewModel(legacyBattery());
    expect(batteryModel.blocking).toBe(true);
    expect(batteryModel.unresolved.join(' ')).toMatch(/battery voltage range/i);
  });
});

// ---- interviewer / extraction guidance -------------------------------------------------------------

describe('interviewer and extraction guidance', () => {
  it('the interviewer is forbidden unverified regulator and current-sufficiency claims', () => {
    expect(INTERVIEWER_SYSTEM_PROMPT).toMatch(/regulator/i);
    expect(INTERVIEWER_SYSTEM_PROMPT).toMatch(/needs? (to be )?(check|verif)/i);
    expect(INTERVIEWER_SYSTEM_PROMPT).toMatch(/current/i);
    expect(INTERVIEWER_SYSTEM_PROMPT).toMatch(/chemistry|cell count/i);
  });

  it('the extraction guidance teaches sourceVolts + transitions as CLAIMS and forbids invented ranges', () => {
    const prompt = buildExtractionPrompt({ turns: [{ role: 'user', content: 'four AA batteries' }] });
    expect(prompt).toMatch(/sourceVolts/);
    expect(prompt).toMatch(/transitions/);
    expect(prompt).toMatch(/claim/i);
    expect(prompt).toMatch(/never (invent|guess)/i);
  });
});
