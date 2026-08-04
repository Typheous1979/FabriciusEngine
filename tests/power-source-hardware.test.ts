// Power-source hardware (feat/power-source-hardware; #68/#22/#85 slice) — the FIRST satisfiable
// source→rail path: battery cells → Keystone 2478 holder → Traco TSR 1-2433 regulator → 3.3 V rail →
// ESP32-WROOM-32 VDD. Everything catalog-backed with authoritative evidence; nothing fabricated:
//   - the `via:'part'` chain arm verifies an EXACTLY-NAMED catalog converter against its modeled
//     VIN/VOUT paths, bounded range, output rail, and evidence — satisfied/violated/unknown;
//   - the recommender places holder + regulator ONLY when the captured source + transition prove it,
//     wires holder→VIN, VOUT→3.3 V rail, shared GND, and never invents a converter from a bare rail;
//   - the ESP32-WROOM-32 MODULE gains its honest direct VDD path (3.0–3.6 V, Espressif datasheet, no
//     onboard-regulator fiction) — a claimed four-AA feed straight into VDD is now PROVEN violated;
//   - voltage compatibility is stated as voltage compatibility ONLY: current draw, regulator thermal
//     behavior, and battery life remain explicitly unchecked;
//   - legacy/non-engaged shapes and the Pico intrinsic controls stay byte-identical.

// INTENT SHIFT (operator live review of PR #93): part-specific voltage limits now
// require EXACT identity — a family alone never resolves a module. This scenario has
// always been about this exact board, so it names it; family-only cases are covered
// by tests/power-exact-identity.test.ts.
import { describe, it, expect } from 'vitest';
import {
  assessPowerChain,
  converterPowerPath,
  boardPowerPath,
} from '../src/checks/power-chain';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { FIXTURE_PARTS } from '../src/modules/search/fixtures/parts';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { designPresentationModel } from '../src/presentation/presentation-model';
import { renderArtifactText } from '../src/presentation/render-text';
import { POWER_CHAIN_VOLTAGE_ONLY_NOTE } from '../src/presentation/honesty';
import { applyRequirementsDefaults, DEFAULT_IO, type Requirements } from '../src/shared/models';
import type { Part } from '../src/shared/models/part';

const provider = new FixtureComponentSearchProvider();
const recommender = new TrivialRecommender();

async function part(mpn: string): Promise<Part> {
  const hit = await provider.getByMpn(mpn);
  if (!hit) throw new Error(`fixture ${mpn} not found`);
  return hit;
}

/** SATISFIED: four alkaline AAs with an explicit bounded range INSIDE the TSR 1-2433 window
 *  (4.75–36 V — a fresh-ish measured floor of 4.8 V; the honest full alkaline envelope 3.6–6.6 V
 *  deliberately VIOLATES the window and is the range-violation control below). */
const satisfiedReq = (): Requirements =>
  applyRequirementsDefaults({
    projectType: 'other',
    mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
    supply: {
      railVolts: 3.3,
      source: 'battery',
      sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.4 },
      transitions: [{ toVolts: 3.3, via: 'part', part: 'TSR 1-2433', inputPath: 'VIN' }],
    },
    io: { ...DEFAULT_IO, digitalIn: 1 },
    functions: ['button'],
    constraints: [{ kind: 'battery-powered', value: true }],
  });

const converterFor = async () => {
  const tsr = await part('TSR 1-2433');
  return (claim: { part?: string }) => (claim.part === tsr.mpn ? tsr : undefined);
};

// ---- catalog representation ------------------------------------------------------------------------

describe('catalog parts and provenance (#85)', () => {
  it('the Keystone 2478 four-AA holder exists with exact identity and cell data', async () => {
    const holder = await part('2478');
    expect(holder.manufacturer).toBe('Keystone Electronics');
    expect(holder.attributes.find((a) => a.key === 'cell_count')?.value).toBe(4);
  });

  it('the Traco TSR 1-2433 exists with modeled VIN/VOUT/GND paths, bounded range and evidence', async () => {
    const tsr = await part('TSR 1-2433');
    expect(tsr.manufacturer).toBe('Traco Power');
    const path = converterPowerPath(tsr);
    expect(path).toBeDefined();
    expect(path?.path).toBe('VIN');
    expect(path?.outputPath).toBe('VOUT');
    expect(path?.acceptedMinVolts).toBe(4.75);
    expect(path?.acceptedMaxVolts).toBe(36);
    expect(path?.outputRailVolts).toBe(3.3);
    expect(path?.evidence).toMatch(/TSR 1/);
  });

  it('the ESP32-WROOM-32 module gains its HONEST direct VDD path — no onboard regulator fiction', async () => {
    const esp = await part('ESP32-WROOM-32');
    const path = boardPowerPath(esp);
    expect(path?.path).toBe('VDD');
    expect(path?.acceptedMinVolts).toBe(3.0);
    expect(path?.acceptedMaxVolts).toBe(3.6);
    expect(path?.outputRailVolts).toBe(3.3);
    expect(path?.evidence).toMatch(/Espressif/);
    // The honest statement, not the fiction: the module HAS no onboard regulator, and the modeled
    // acceptance ceiling is 3.6 V (locked above) — no fabricated higher-voltage capability exists.
    expect(path?.evidence).toMatch(/no onboard regulator/i);
  });

  it('EVERY fixture carrying power-path attributes has complete non-machine provenance', () => {
    for (const raw of FIXTURE_PARTS) {
      if (!raw.attributes.some((a) => a.key.startsWith('power_'))) continue;
      expect(raw.provenance, `${raw.mpn} must carry provenance`).toBeDefined();
      expect(raw.provenance?.sourceDocument.length ?? 0).toBeGreaterThan(10);
      expect(raw.provenance?.retrievedDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(raw.provenance?.evidenceLevel).not.toBe('machine-suggested');
      expect(raw.provenance?.schemaVersion).toBeGreaterThanOrEqual(1);
    }
  });
});

// ---- the via:'part' assessment ---------------------------------------------------------------------

describe("assessPowerChain via:'part' — exact catalog verification", () => {
  it('SATISFIED: bounded 4.8–6.4 V source through the TSR 1-2433 to the 3.3 V rail', async () => {
    const a = assessPowerChain(satisfiedReq(), await part('ESP32-WROOM-32'), {
      converterFor: await converterFor(),
    });
    expect(a.status).toBe('satisfied');
    const verdict = a.verdicts.find((v) => v.via === 'part');
    expect(verdict?.status).toBe('satisfied');
    expect(verdict?.reason).toContain('TSR 1-2433');
  });

  it('VIOLATED: the honest full alkaline envelope (3.6–6.6 V) falls below the 4.75 V input minimum', async () => {
    const req = satisfiedReq();
    req.supply.sourceVolts = { chemistry: 'alkaline', cellCount: 4 }; // derived 3.6–6.6
    const a = assessPowerChain(req, await part('ESP32-WROOM-32'), { converterFor: await converterFor() });
    expect(a.status).toBe('violated');
    expect(a.verdicts.find((v) => v.via === 'part')?.reason).toMatch(/4\.75/);
  });

  it('VIOLATED: converter output not matching the destination rail is a PROVEN mismatch', async () => {
    const req = satisfiedReq();
    req.supply.railVolts = 5;
    req.supply.transitions = [{ toVolts: 5, via: 'part', part: 'TSR 1-2433', inputPath: 'VIN' }];
    const a = assessPowerChain(req, await part('ESP32-WROOM-32'), { converterFor: await converterFor() });
    const verdict = a.verdicts.find((v) => v.via === 'part');
    expect(verdict?.status).toBe('violated');
    expect(verdict?.ownership).toBe('design-incompatible');
    expect(verdict?.reason).toMatch(/3\.3/);
  });

  it('UNKNOWN: a transition claim without an exact named catalog part stays a claim', async () => {
    const req = satisfiedReq();
    req.supply.transitions = [{ toVolts: 3.3, via: 'part' }];
    const a = assessPowerChain(req, await part('ESP32-WROOM-32'), { converterFor: await converterFor() });
    const verdict = a.verdicts.find((v) => v.via === 'part');
    expect(verdict?.status).toBe('unknown');
    expect(verdict?.ownership).toBe('catalog-resolvable');
  });

  it('UNKNOWN: a generic/unresolved regulator name never satisfies', async () => {
    const req = satisfiedReq();
    req.supply.transitions = [{ toVolts: 3.3, via: 'part', part: 'GENERIC-BUCK-MODULE' }];
    const a = assessPowerChain(req, await part('ESP32-WROOM-32'), { converterFor: await converterFor() });
    expect(a.verdicts.find((v) => v.via === 'part')?.status).toBe('unknown');
  });

  it('UNKNOWN: a resolved part without full modeled paths/evidence never satisfies', async () => {
    const bare = await part('2478'); // real part, no power path attributes
    const req = satisfiedReq();
    req.supply.transitions = [{ toVolts: 3.3, via: 'part', part: '2478' }];
    const a = assessPowerChain(req, await part('ESP32-WROOM-32'), {
      converterFor: (c) => (c.part === '2478' ? bare : undefined),
    });
    const verdict = a.verdicts.find((v) => v.via === 'part');
    expect(verdict?.status).toBe('unknown');
    expect(verdict?.ownership).toBe('catalog-resolvable');
  });

  it('UNKNOWN: a claim naming the wrong input path cannot borrow the modeled one', async () => {
    const req = satisfiedReq();
    req.supply.transitions = [{ toVolts: 3.3, via: 'part', part: 'TSR 1-2433', inputPath: 'VCC' }];
    const a = assessPowerChain(req, await part('ESP32-WROOM-32'), { converterFor: await converterFor() });
    expect(a.verdicts.find((v) => v.via === 'part')?.status).toBe('unknown');
  });

  it('UNKNOWN: a nominal-only source never satisfies the converter window', async () => {
    const req = satisfiedReq();
    req.supply.sourceVolts = { nominalVolts: 6 };
    const a = assessPowerChain(req, await part('ESP32-WROOM-32'), { converterFor: await converterFor() });
    expect(a.verdicts.find((v) => v.via === 'part')?.status).toBe('unknown');
  });

  it('VIOLATED: the claimed four-AA feed STRAIGHT into ESP32 VDD is now proven incompatible', async () => {
    const req = satisfiedReq();
    req.supply.transitions = [{ toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VDD' }];
    const a = assessPowerChain(req, await part('ESP32-WROOM-32'), { converterFor: await converterFor() });
    const verdict = a.verdicts.find((v) => v.via === 'board-intrinsic');
    expect(verdict?.status).toBe('violated');
    expect(verdict?.ownership).toBe('design-incompatible');
    expect(verdict?.reason).toMatch(/3\.6\s?V/);
  });
});

// ---- recommender placement and wiring --------------------------------------------------------------

describe('recommend(): the generated source→rail path', () => {
  it('SATISFIED end to end: holder + regulator placed, wired holder→VIN, VOUT→rail, shared GND', async () => {
    const result = await recommender.recommend(satisfiedReq(), provider);
    expect(result.powerChain?.status).toBe('satisfied');

    // BOM: holder (quantity 1, matching cell count) + regulator, honestly-roled
    const holderLine = result.bom.lines.find((l) => l.mpn === '2478');
    const regLine = result.bom.lines.find((l) => l.mpn === 'TSR 1-2433');
    expect(holderLine).toMatchObject({ quantity: 1, role: 'battery holder' });
    expect(regLine).toMatchObject({ quantity: 1, role: 'voltage regulator' });

    // Netlist: BT→VIN, VOUT→VCC rail, shared GND
    const nets = result.netlist.nets;
    const vbat = nets.find((n) => n.name === 'VBAT');
    expect(vbat?.connections).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ pin: '+' }),
        expect.objectContaining({ pin: 'VIN' }),
      ]),
    );
    const vcc = nets.find((n) => n.name === 'VCC');
    expect(vcc?.connections.some((c) => c.pin === 'VOUT')).toBe(true);
    const gnd = nets.find((n) => n.name === 'GND');
    expect(gnd?.connections.some((c) => c.pin === '-')).toBe(true);
    expect(gnd?.connections.some((c) => c.pin === 'GND' && c.component.startsWith('VR'))).toBe(true);

    // no withheld power, structurally clean claims
    expect(result.withheldPower).toBeUndefined();
    expect(designPresentationModel(result).status.overall).not.toBe('blocked');
  });

  it('never fabricates a converter merely because a 3.3 V rail was declared (legacy shape)', async () => {
    const legacy = applyRequirementsDefaults({
      mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
      supply: { railVolts: 3.3, source: 'usb' },
      io: { ...DEFAULT_IO, digitalIn: 1 },
      functions: ['button'],
    });
    const result = await recommender.recommend(legacy, provider);
    expect(result.bom.lines.some((l) => l.mpn === 'TSR 1-2433' || l.mpn === '2478')).toBe(false);
    expect('powerChain' in result).toBe(false);
  });

  it('an unknown chain places NO power hardware and withholds every power tie', async () => {
    const req = satisfiedReq();
    req.supply.sourceVolts = { nominalVolts: 6 }; // unbounded => unknown
    const result = await recommender.recommend(req, provider);
    expect(result.powerChain?.status).toBe('unknown');
    expect(result.bom.lines.some((l) => l.mpn === 'TSR 1-2433' || l.mpn === '2478')).toBe(false);
    expect(result.netlist.nets.find((n) => n.name === 'VCC')).toBeUndefined();
    expect((result.withheldPower ?? []).length).toBeGreaterThan(0);
  });

  it('a violated chain (full alkaline envelope under the VIN minimum) blocks, placing nothing', async () => {
    const req = satisfiedReq();
    req.supply.sourceVolts = { chemistry: 'alkaline', cellCount: 4 };
    const result = await recommender.recommend(req, provider);
    expect(result.powerChain?.status).toBe('violated');
    expect(result.bom.lines.some((l) => l.mpn === 'TSR 1-2433')).toBe(false);
    expect(designPresentationModel(result).status.overall).toBe('blocked');
  });
});

// ---- presentation honesty --------------------------------------------------------------------------

describe('presentation: voltage compatibility is NOT current sufficiency', () => {
  it('the satisfied design carries the voltage-only note in the model AND the text render', async () => {
    const result = await recommender.recommend(satisfiedReq(), provider);
    const model = designPresentationModel(result);
    expect(model.powerChainNote).toBe(POWER_CHAIN_VOLTAGE_ONLY_NOTE);
    expect(POWER_CHAIN_VOLTAGE_ONLY_NOTE).toMatch(/voltage compatibility only/i);
    expect(POWER_CHAIN_VOLTAGE_ONLY_NOTE).toMatch(/current draw/i);
    expect(POWER_CHAIN_VOLTAGE_ONLY_NOTE).toMatch(/thermal/i);
    expect(POWER_CHAIN_VOLTAGE_ONLY_NOTE).toMatch(/battery life/i);
    expect(renderArtifactText(result)).toContain(POWER_CHAIN_VOLTAGE_ONLY_NOTE);
  });

  it('a satisfied chain never claims full verification or current sufficiency anywhere', async () => {
    const result = await recommender.recommend(satisfiedReq(), provider);
    const rendered = renderArtifactText(result);
    expect(rendered).not.toMatch(/fully verified|current[- ]sufficient|safe to power/i);
  });

  it('legacy renders carry NO note and stay byte-stable (no powerChainNote for non-engaged shapes)', async () => {
    const legacy = applyRequirementsDefaults({
      mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
      supply: { railVolts: 3.3, source: 'usb' },
      io: { ...DEFAULT_IO, digitalIn: 1 },
      functions: ['button'],
    });
    const result = await recommender.recommend(legacy, provider);
    expect(designPresentationModel(result).powerChainNote).toBeUndefined();
    expect(renderArtifactText(result)).not.toContain(POWER_CHAIN_VOLTAGE_ONLY_NOTE);
  });
});

// ---- eligibility + controls ------------------------------------------------------------------------

describe('eligibility and standing controls', () => {
  it('the satisfied scenario passes the generation-eligibility preflight', async () => {
    const elig = await assessGenerationEligibility(satisfiedReq(), provider);
    expect(elig.eligible).toBe(true);
    expect(elig.blockers).toEqual([]);
  });

  it('the Pico intrinsic-path control is unchanged (bounded 3×AA through modeled VSYS)', async () => {
    const pico = applyRequirementsDefaults({
      mcu: { family: 'rp2040', part: 'RASPBERRY-PI-PICO' },
      supply: {
        railVolts: 3.3,
        source: 'battery',
        sourceVolts: { chemistry: 'alkaline', cellCount: 3 },
        transitions: [{ toVolts: 3.3, via: 'board-intrinsic', inputPath: 'VSYS' }],
      },
      io: { ...DEFAULT_IO, digitalIn: 1 },
      functions: ['button'],
    });
    const elig = await assessGenerationEligibility(pico, provider);
    expect(elig.eligible).toBe(true);
  });
});
