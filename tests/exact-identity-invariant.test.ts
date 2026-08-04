// The EXACT-IDENTITY INVARIANT (operator blocker from adversary run 2026-08-04T03-53-43-555Z):
// part-specific electrical evidence may be used ONLY when the exact catalog part was established
// in Requirements. The defect: the checks layer took its board from the placed BOM line, so a
// family-level FALLBACK supplied that module's limits and the artifact asserted a proven power
// chain ("battery source 4–5V proven to supply every declared rail") while the eligibility gate
// correctly reported board-identity-unknown.
//
// A fallback may be PLACED and disclosed. It may never establish input-voltage limits, intrinsic
// conversion capability, path names, rail compatibility, or a satisfied verdict.

import { describe, it, expect } from 'vitest';
import { assessGenerationEligibility } from '../src/application/generation-eligibility';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { makeCheckContext } from '../src/checks/context';
import { constraintBattery } from '../src/checks/constraint';
import { designPresentationModel } from '../src/presentation/presentation-model';
import { applyRequirementsDefaults, type Requirements } from '../src/shared/models';
import type { Part } from '../src/shared/models/part';

const provider = new FixtureComponentSearchProvider();

/** Run the REAL recommender, then the REAL checks over its artifact — the artifact surface the
 *  novice reads. */
async function artifactCheck(req: Requirements) {
  const result = await new TrivialRecommender().recommend(req, provider);
  const parts = new Map<string, Part>();
  for (const line of result.bom.lines) {
    const part = await provider.getByMpn(line.mpn);
    if (part) parts.set(line.mpn, part);
  }
  const ctx = makeCheckContext({
    requirements: req,
    bom: result.bom,
    netlist: result.netlist,
    parts,
  });
  return { result, check: constraintBattery(ctx) };
}

const intrinsic = (
  mcu: Requirements['mcu'],
  sourceVolts: Requirements['supply']['sourceVolts'],
  rail: number,
  inputPath: string,
): Requirements =>
  applyRequirementsDefaults({
    projectType: 'other',
    mcu,
    supply: {
      railVolts: rail,
      source: 'battery',
      sourceVolts,
      transitions: [{ toVolts: rail, via: 'board-intrinsic', inputPath }],
    },
    io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
    functions: ['button'],
    constraints: [{ kind: 'battery-powered', value: true }],
  });

// The adversary's exact shape: family-only rp2040, 4.0–5.0 V — far outside the ±0.3 V
// rail-tolerance rule, so any "proven" verdict could ONLY come from the board's modeled VSYS path.
const FAMILY_ONLY_PICO = () =>
  intrinsic({ family: 'rp2040' }, { minVolts: 4.0, maxVolts: 5.0 }, 3.3, 'VSYS');

// ---- 1. the reproduction --------------------------------------------------------------------------

describe('the adversary defect: family fallback must never become safety evidence', () => {
  it('eligibility reports board-identity-unknown', async () => {
    const eligibility = await assessGenerationEligibility(FAMILY_ONLY_PICO(), provider);
    expect(eligibility.eligible).toBe(false);
    expect(eligibility.blockers.map((b) => b.code)).toContain('board-identity-unknown');
    expect(eligibility.blockers.find((b) => b.code === 'board-identity-unknown')?.ownership).toBe(
      'conversation-resolvable',
    );
  });

  it('the checks report UNKNOWN — never satisfied — and cite no Pico path or limits', async () => {
    const { check, result } = await artifactCheck(FAMILY_ONLY_PICO());
    expect(check.status).toBe('unknown');
    expect(check.detail).not.toMatch(/proven to supply every declared rail/);
    expect(check.detail).not.toContain('RASPBERRY-PI-PICO');
    expect(check.detail).not.toMatch(/VSYS|1\.8|5\.5/);
    // the explicit unknown STATES that exact identity is unavailable — never a silent omission
    expect(check.detail).toMatch(/the exact board is not known/i);
    // the fallback is still PLACED (representation) — it is simply never cited as proof
    expect(result.bom.lines.some((l) => l.mpn === 'RASPBERRY-PI-PICO')).toBe(true);
  });

  it('artifact and review agree: no layer upgrades unknown to satisfied', async () => {
    const req = FAMILY_ONLY_PICO();
    const { result, check } = await artifactCheck(req);
    const eligibility = await assessGenerationEligibility(req, provider);
    expect(eligibility.eligible).toBe(false);
    expect(check.status).not.toBe('satisfied');
    expect(result.powerChain?.status).not.toBe('satisfied');
    const design = designPresentationModel(result);
    expect(design.status.overall).not.toBe('ready-for-review');
    // no board-derived proof anywhere on the rendered design
    expect(JSON.stringify(design)).not.toMatch(/proven to supply every declared rail/);
  });

  it('no unnamed exact board appears in any withheld-power reason', async () => {
    const { result } = await artifactCheck(FAMILY_ONLY_PICO());
    const reasons = (result.withheldPower ?? []).map((w) => w.reason).join(' ');
    expect(reasons).not.toContain('RASPBERRY-PI-PICO');
    expect(reasons).toMatch(/the exact board is not known/i);
  });
});

// ---- 2. family-only never gains evidence; exact identity still does --------------------------------

describe('the invariant across families and paths', () => {
  it('family-only ESP32 never gains WROOM-32 evidence', async () => {
    const { check } = await artifactCheck(
      intrinsic({ family: 'esp32' }, { minVolts: 3.0, maxVolts: 3.6 }, 3.3, 'VDD'),
    );
    expect(check.status).toBe('unknown');
    expect(check.detail).not.toContain('ESP32-WROOM-32');
  });

  it('EXACT ESP32-WROOM-32 still gets its modeled VDD check (violation preserved)', async () => {
    const req = intrinsic(
      { family: 'esp32', part: 'ESP32-WROOM-32' },
      { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
      3.3,
      'VDD',
    );
    const { check } = await artifactCheck(req);
    expect(check.status).toBe('violated');
    expect(check.detail).toContain('ESP32-WROOM-32 VDD accepts at most 3.6V');
    const eligibility = await assessGenerationEligibility(req, provider);
    expect(eligibility.blockers.some((b) => b.ownership === 'design-incompatible')).toBe(true);
  });

  it('EXACT Raspberry Pi Pico still gets its modeled VSYS check (satisfied stays satisfied)', async () => {
    const req = intrinsic(
      { family: 'rp2040', part: 'RASPBERRY-PI-PICO' },
      { minVolts: 4.0, maxVolts: 5.0 },
      3.3,
      'VSYS',
    );
    const { check } = await artifactCheck(req);
    expect(check.status).toBe('satisfied');
    expect((await assessGenerationEligibility(req, provider)).eligible).toBe(true);
  });

  it('EXACT Arduino with an unmodeled input path stays catalog-resolvable', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'other',
      mcu: { family: 'atmega328-arduino', part: 'ARDUINO-UNO-R3' },
      supply: {
        railVolts: 0,
        source: 'battery',
        sourceVolts: { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
        directInput: { inputPath: 'VDD', converterRefused: true },
      },
      io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
      functions: ['button'],
      constraints: [{ kind: 'battery-powered', value: true }],
    });
    const eligibility = await assessGenerationEligibility(req, provider);
    expect(eligibility.blockers.find((b) => b.code === 'board-input-path-unmodeled')?.ownership).toBe(
      'catalog-resolvable',
    );
  });

  it('directInput obeys exact identity exactly as the intrinsic-conversion path does', async () => {
    const familyOnlyDirect = applyRequirementsDefaults({
      projectType: 'other',
      mcu: { family: 'rp2040' },
      supply: {
        railVolts: 0,
        source: 'battery',
        sourceVolts: { minVolts: 4.0, maxVolts: 5.0 },
        directInput: { inputPath: 'VSYS' },
      },
      io: { digitalIn: 1, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 0, spi: 0, uart: 0 },
      functions: ['button'],
      constraints: [{ kind: 'battery-powered', value: true }],
    });
    const eligibility = await assessGenerationEligibility(familyOnlyDirect, provider);
    expect(eligibility.blockers.map((b) => b.code)).toContain('board-identity-unknown');
    const { check } = await artifactCheck(familyOnlyDirect);
    expect(check.status).toBe('unknown');
    expect(check.detail).not.toContain('RASPBERRY-PI-PICO');
  });

  it('the Keystone + Traco conversion path is unchanged and still Ready', async () => {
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
    expect((await assessGenerationEligibility(valid, provider)).eligible).toBe(true);
    const { check } = await artifactCheck(valid);
    expect(check.status).toBe('satisfied');
  });
});

// ---- 3. substitution stays disclosed, never cited as proof -----------------------------------------

describe('substitution disclosure', () => {
  it('a NAMED-but-unresolvable board is still declared as a family-level substitution', async () => {
    const named = intrinsic(
      { family: 'atmega328-arduino', part: 'Arduino Uno' }, // not an exact catalog identity
      { chemistry: 'alkaline', cellCount: 4, minVolts: 4.8, maxVolts: 6.2 },
      5,
      'VIN',
    );
    const { result, check } = await artifactCheck(named);
    const coverage = result.coverage.map((c) => `${c.request} ${c.reason}`).join(' ');
    expect(coverage).toMatch(/family-level .* was selected instead/);
    // ...and that substitution never becomes evidence
    expect(check.status).toBe('unknown');
    expect(check.detail).not.toContain('ARDUINO-UNO-R3');
  });
});
