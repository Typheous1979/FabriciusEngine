// Increment C (M7, #25 evidence) — catalog parts for the starving tags. Four tags stop producing
// honest-but-empty designs: rotary-encoder + buzzer + distance + sd-storage are SERVED as real fixture
// parts through the existing registry seams (selection table + wiring template + io consumption) with
// ZERO core-logic change. Distance lands as the HC-SR04 by operator reversal: two brief-pool personas
// name it, and function parts have NO substitution-declaration mechanism (unlike mcu.part) — a
// different brand would be a silent substitution (#21/#72 class). Its HONEST 5 V attribute trips the
// rail check on 3.3 V builds (the tracked #23 exposure) and passes the dominant 5 V-Uno case.
// motor-servo / motor-dc / speaker stay DEFERRED (power/driver/audio-chain sessions) — their wording
// locks are asserted unchanged here. Network-free, fixtures-only.

// INTENT SHIFT (final operator review of PR #93): part-specific supply evidence now requires
// EXACT controller identity, so a fixture asserting the rail check SATISFIED must name the
// board it was always about. Family-only behavior (honest unknown) is covered by
// tests/exact-identity-invariant.test.ts.
import { describe, it, expect } from 'vitest';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { WIRING_REGISTRY } from '../src/modules/recommend/wiring';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import type { ComponentSearchProvider } from '../src/modules/search/component-search-provider';
import { applyRequirementsDefaults, DEFAULT_IO, validateNetlist } from '../src/shared/models';
import type { Requirements, Part } from '../src/shared/models';
import type { Net, Netlist } from '../src/shared/models/netlist';
import { makeCheckContext } from '../src/checks/context';
import { runRules } from '../src/checks/rule';
import { scoreScenario } from '../src/evals/scoring/scenario-score';
import { CHECK_CONSTRAINT_SUPPLY_RAIL } from '../src/checks/constraint';
import { CHECK_JOB_FITNESS } from '../src/checks/job-fitness';

const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();

// INTENT SHIFT (operator live review of PR #93): part-specific evidence — including the
// controller's modeled tone output — now requires EXACT identity, so a scenario that expects the
// audio pair to PLACE must name the board it was always about. Family-only behavior (no exact
// evidence, nothing placed) is covered by tests/power-exact-identity.test.ts.
const ESP = {
  mcu: { family: 'esp32' as const, part: 'ESP32-WROOM-32' },
  supply: { railVolts: 3.3, source: 'usb' as const },
};
const UNO = {
  mcu: { family: 'atmega328-arduino' as const, part: 'ARDUINO-UNO-R3' },
  supply: { railVolts: 5, source: 'usb' as const },
};

const netByName = (netlist: Netlist, name: string): Net | undefined =>
  netlist.nets.find((n) => n.name === name);
const onNet = (net: Net | undefined, ref: string, pin: string): boolean =>
  Boolean(net?.connections.some((c) => c.component === ref && c.pin === pin));

// The real oracle over a recommended design (the wiring-registry.test.ts pattern).
async function runOracle(req: Requirements) {
  const { bom, netlist, coverage, unaccountedIo } = await recommender.recommend(req, provider);
  const mpns = new Set<string>();
  bom.lines.forEach((l) => mpns.add(l.mpn));
  netlist.components.forEach((c) => {
    if (c.mpn !== undefined) mpns.add(c.mpn);
  });
  const parts = new Map<string, Part>();
  for (const mpn of mpns) {
    const part = await (provider as ComponentSearchProvider).getByMpn(mpn);
    if (part) parts.set(mpn, part);
  }
  const ctx = makeCheckContext({ requirements: req, bom, netlist, parts });
  const results = runRules(ctx);
  return { bom, netlist, coverage, unaccountedIo, results, score: scoreScenario(results) };
}

describe('rotary-encoder — served (the canary catch class; category + io entry pre-existed)', () => {
  it('EC11 lands in the BOM; A/B wire to two GPIOs; common to GND; coverage EMPTY', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'other',
      ...ESP,
      functions: ['rotary-encoder'],
      io: { ...DEFAULT_IO, digitalIn: 2 },
    });
    const { bom, netlist, coverage, unaccountedIo, results } = await runOracle(req);

    const line = bom.lines.find((l) => l.mpn === 'EC11');
    expect(line?.role).toBe('rotary encoder');
    expect(coverage).toEqual([]); // no omission line — the tag is SERVED

    const enc = netlist.components.find((c) => c.kind === 'encoder')!;
    const mcu = netlist.components.find((c) => c.kind === 'mcu')!;
    expect(onNet(netByName(netlist, 'GND'), enc.ref, 'C')).toBe(true);
    for (const pin of ['A', 'B'] as const) {
      const net = netByName(netlist, `${enc.ref}_${pin}`)!;
      expect(onNet(net, enc.ref, pin)).toBe(true);
      const mcuConn = net.connections.find((c) => c.component === mcu.ref)!;
      expect(mcu.pins.find((p) => p.id === mcuConn.pin)?.role).toBe('GPIO');
    }
    // the declared digitalIn:2 is ACCOUNTED by the encoder (the pre-existing consumption entry engages)
    expect(unaccountedIo).toEqual([]);
    // mechanical part: no supply_voltage — first-class, never a violation (the button precedent)
    const rail = results.find((r) => r.id === CHECK_CONSTRAINT_SUPPLY_RAIL)!;
    expect(rail.detail).toContain('EC11: no supply_voltage');
    expect(rail.status).not.toBe('violated');
  });
});

describe('buzzer — served (run-1 evidence class)', () => {
  it('the 3.3 V buzzer module lands; VCC/GND to rails; IN on a GPIO; digitalOut accounted', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'other',
      ...ESP,
      functions: ['buzzer'],
      io: { ...DEFAULT_IO, digitalOut: 1 },
    });
    const { bom, netlist, coverage, unaccountedIo, results, score } = await runOracle(req);

    expect(bom.lines.find((l) => l.mpn === 'BUZZER-3V3-ACT')?.role).toBe('buzzer module');
    expect(coverage).toEqual([]);
    const bz = netlist.components.find((c) => c.kind === 'buzzer')!;
    expect(onNet(netByName(netlist, 'VCC'), bz.ref, 'VCC')).toBe(true);
    expect(onNet(netByName(netlist, 'GND'), bz.ref, 'GND')).toBe(true);
    const inNet = netByName(netlist, `${bz.ref}_IN`)!;
    expect(onNet(inNet, bz.ref, 'IN')).toBe(true);
    expect(unaccountedIo).toEqual([]); // digitalOut:1 accounted by the buzzer entry
    expect(results.find((r) => r.id === CHECK_CONSTRAINT_SUPPLY_RAIL)?.status).toBe('satisfied'); // 3.3 V ok
    expect(results.find((r) => r.id === CHECK_JOB_FITNESS)?.status).toBe('satisfied');
    expect(validateNetlist(netlist).valid).toBe(true);
    expect(score.violated).toBe(0);
  });
});

describe('distance — served as the HC-SR04 (operator reversal: the part novices actually name)', () => {
  it('on the dominant 5 V Uno build: HC-SR04 lands, TRIG/ECHO wire to GPIOs, rail check SATISFIED, score 1.0', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'robotics',
      ...UNO,
      functions: ['distance'],
      io: { ...DEFAULT_IO, digitalIn: 1, digitalOut: 1 },
    });
    const { bom, netlist, coverage, unaccountedIo, results, score } = await runOracle(req);

    expect(bom.lines.find((l) => l.mpn === 'HC-SR04')?.role).toBe('distance sensor');
    expect(coverage).toEqual([]);
    const ds = netlist.components.find((c) => c.kind === 'distance')!;
    const mcu = netlist.components.find((c) => c.kind === 'mcu')!;
    expect(onNet(netByName(netlist, 'VCC'), ds.ref, 'VCC')).toBe(true);
    expect(onNet(netByName(netlist, 'GND'), ds.ref, 'GND')).toBe(true);
    for (const pin of ['TRIG', 'ECHO'] as const) {
      const net = netByName(netlist, `${ds.ref}_${pin}`)!;
      expect(onNet(net, ds.ref, pin)).toBe(true);
      const mcuConn = net.connections.find((c) => c.component === mcu.ref)!;
      expect(mcu.pins.find((p) => p.id === mcuConn.pin)?.role).toBe('GPIO');
    }
    expect(unaccountedIo).toEqual([]); // TRIG (digitalOut) + ECHO (digitalIn) both accounted
    const rail = results.find((r) => r.id === CHECK_CONSTRAINT_SUPPLY_RAIL)!;
    expect(rail.status).toBe('satisfied');
    expect(rail.detail).toContain('HC-SR04: 5V ok');
    expect(score.violated).toBe(0);
    expect(score.score).toBe(1);
  });

  it('on a 3.3 V build the HONEST 5 V attribute trips the rail check — the tracked #23 exposure, never hidden', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'robotics',
      ...ESP,
      functions: ['distance'],
    });
    const { results } = await runOracle(req);
    const rail = results.find((r) => r.id === CHECK_CONSTRAINT_SUPPLY_RAIL)!;
    expect(rail.status).toBe('violated');
    expect(rail.detail).toContain('HC-SR04: 5V vs rail(s) 3.3V');
  });
});

describe('sd-storage — served as a 3.3 V SPI microSD module (single-device point-to-point)', () => {
  it('the module lands; CS/MOSI/MISO/SCK each wire to a GPIO; spi count accounted; rail ok on 3.3 V', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'other',
      ...ESP,
      functions: ['sd-storage'],
      io: { ...DEFAULT_IO, spi: 1 },
    });
    const { bom, netlist, coverage, unaccountedIo, results, score } = await runOracle(req);

    expect(bom.lines.find((l) => l.mpn === 'MICROSD-SPI-MOD')?.role).toBe('SD card module');
    expect(coverage).toEqual([]);
    const sd = netlist.components.find((c) => c.kind === 'sdcard')!;
    const mcu = netlist.components.find((c) => c.kind === 'mcu')!;
    expect(onNet(netByName(netlist, 'VCC'), sd.ref, 'VCC')).toBe(true);
    expect(onNet(netByName(netlist, 'GND'), sd.ref, 'GND')).toBe(true);
    for (const pin of ['CS', 'MOSI', 'MISO', 'SCK'] as const) {
      const net = netByName(netlist, `${sd.ref}_${pin}`)!;
      expect(onNet(net, sd.ref, pin)).toBe(true);
      const mcuConn = net.connections.find((c) => c.component === mcu.ref)!;
      expect(mcu.pins.find((p) => p.id === mcuConn.pin)?.role).toBe('GPIO');
    }
    expect(unaccountedIo).toEqual([]); // the spi:1 count is accounted by the module's consumption entry
    expect(results.find((r) => r.id === CHECK_CONSTRAINT_SUPPLY_RAIL)?.status).toBe('satisfied');
    expect(validateNetlist(netlist).valid).toBe(true);
    expect(score.violated).toBe(0);
  });
});

describe('the deferred tags — wording locks UNCHANGED (ratified split)', () => {
  it('motor-servo and motor-dc stay unmapped ("no matching part category in the catalog")', async () => {
    for (const tag of ['motor-servo', 'motor-dc'] as const) {
      const req = applyRequirementsDefaults({ projectType: 'robotics', ...ESP, functions: [tag] });
      const result = await recommender.recommend(req, provider);
      expect(result.coverage).toContainEqual({
        request: `${tag} (function)`,
        reason: 'no matching part category in the catalog',
      });
      expect(result.bom.lines.length).toBe(1); // the MCU only — no substitute
    }
  });

  // Intent-shift (audio-output slice, flagged): this WAS the "speaker stays mapped-but-fixtureless"
  // lock — that deferral explicitly named "the audio-chain session", which is this slice. The tag is
  // now SERVED through the audio subsystem: on the ESP shape's 3.3 V rail with a tone-capable
  // controller the exact TPA711 + CDS-25148-L100 pair places through the deterministic audio chain
  // (never a template walk, never an MCU-direct wire). The never-silent guarantee is unchanged in
  // direction: the tag either places or gets its honest disclosure line — the unsatisfied paths are
  // locked exhaustively in audio-output-chain.test.ts.
  it('speaker is now SERVED via the audio chain: the exact pair places, no omission line', async () => {
    const req = applyRequirementsDefaults({ projectType: 'other', ...ESP, functions: ['speaker'] });
    const result = await recommender.recommend(req, provider);
    expect(result.audioChain?.status).toBe('satisfied');
    expect(result.bom.lines.some((l) => l.mpn === 'TPA711' && l.role === 'audio amplifier')).toBe(true);
    expect(result.bom.lines.some((l) => l.mpn === 'CDS-25148-L100' && l.role === 'speaker')).toBe(true);
    expect(result.coverage).toEqual([]);
  });
});

describe('registry hygiene — the new templates carry no support parts and the right shapes', () => {
  it('the four new categories map to their templates; deferred categories stay templateless', () => {
    expect(WIRING_REGISTRY['rotary-encoder']?.kind).toBe('encoder');
    expect(WIRING_REGISTRY['buzzer']?.kind).toBe('buzzer');
    expect(WIRING_REGISTRY['distance-sensor']?.kind).toBe('distance');
    expect(WIRING_REGISTRY['sd-card-module']?.kind).toBe('sdcard');
    expect(WIRING_REGISTRY['speaker']).toBeUndefined();
    expect(WIRING_REGISTRY['audio-amplifier']).toBeUndefined();
    for (const cat of ['rotary-encoder', 'buzzer', 'distance-sensor', 'sd-card-module'] as const) {
      expect(WIRING_REGISTRY[cat]?.support ?? []).toEqual([]);
    }
  });
});
