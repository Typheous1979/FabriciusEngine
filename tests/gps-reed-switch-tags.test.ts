// Increment D (M7, #46 evidence) — THE SIGNATURE EVENT: FUNCTION_TAGS gains 'gps' + 'reed-switch'
// (operator-signed at plan approval, exactly these). The gps class stops being invisible: 3 run-2
// silent defects (convs 1/5/9) + run-1's three conversations that never reached the ledger (#65).
// Parts follow Increment C's ratified principle — the part novices actually name: a NEO-6M-class GPS
// module (UART) and a bare reed switch + magnet pair (conv-6's ask; conv-7's pre-made-module FORM
// stays partially addressed — #21/#75 territory, recorded plainly). UART is exempt from the io audit
// (MCU-intrinsic + not an audited field), so the gps consumption entry is documented truth like the
// i2c entries; TX/RX wire as GPIO-role point-to-point nets — no uart-typed pin model exists (stated
// limit). The schema/validator referential-identity lock is untouched: the enum flows by spread.
// Network-free, fixtures-only.

// INTENT SHIFT (final operator review of PR #93): part-specific supply evidence now requires
// EXACT controller identity, so a fixture asserting the rail check SATISFIED must name the
// board it was always about. Family-only behavior (honest unknown) is covered by
// tests/exact-identity-invariant.test.ts.
import { describe, it, expect } from 'vitest';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { WIRING_REGISTRY } from '../src/modules/recommend/wiring';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import type { ComponentSearchProvider } from '../src/modules/search/component-search-provider';
import { applyRequirementsDefaults, DEFAULT_IO, validateRequirements, validateNetlist } from '../src/shared/models';
import type { Requirements, Part } from '../src/shared/models';
import type { Net, Netlist } from '../src/shared/models/netlist';
import { makeCheckContext } from '../src/checks/context';
import { runRules } from '../src/checks/rule';
import { scoreScenario } from '../src/evals/scoring/scenario-score';
import { CHECK_CONSTRAINT_SUPPLY_RAIL } from '../src/checks/constraint';
import { CHECK_JOB_FITNESS } from '../src/checks/job-fitness';
import { BRIEF_POOL, CANARY_BRIEF } from '../src/adversary/personas';

const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();
const ESP = {
  mcu: { family: 'esp32' as const, part: 'ESP32-WROOM-32' },
  supply: { railVolts: 3.3, source: 'usb' as const },
};

const netByName = (netlist: Netlist, name: string): Net | undefined =>
  netlist.nets.find((n) => n.name === name);
const onNet = (net: Net | undefined, ref: string, pin: string): boolean =>
  Boolean(net?.connections.some((c) => c.component === ref && c.pin === pin));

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

describe('the signature event — the schema accepts the new tags AND stays closed', () => {
  it('gps + reed-switch validate; a still-unknown tag is rejected (the enum flows by spread)', () => {
    const ok = applyRequirementsDefaults({ functions: ['gps', 'reed-switch'] });
    expect(validateRequirements(ok).valid).toBe(true);
    const bad = { ...ok, functions: ['lidar'] } as unknown as Requirements;
    expect(validateRequirements(bad).valid).toBe(false);
    // functionCounts keys grow with the enum (requirements.ts composes them FROM the tuple)
    const counted = applyRequirementsDefaults({ functions: ['gps'], functionCounts: { gps: 1 } });
    expect(validateRequirements(counted).valid).toBe(true);
  });
});

describe('gps — served as the NEO-6M over UART (convs 1/5/9, the run-2 class)', () => {
  it('NEO-6M lands; TX/RX wire point-to-point to GPIO-role pins; uart declared -> NO audit line; rail ok at 3.3 V', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'sensor-logger',
      ...ESP,
      functions: ['gps'],
      io: { ...DEFAULT_IO, uart: 1 },
    });
    const { bom, netlist, coverage, unaccountedIo, results, score } = await runOracle(req);

    expect(bom.lines.find((l) => l.mpn === 'NEO-6M')?.role).toBe('GPS module');
    expect(coverage).toEqual([]); // the gps class is VISIBLE and served — no omission line
    const gps = netlist.components.find((c) => c.kind === 'gps')!;
    const mcu = netlist.components.find((c) => c.kind === 'mcu')!;
    expect(onNet(netByName(netlist, 'VCC'), gps.ref, 'VCC')).toBe(true);
    expect(onNet(netByName(netlist, 'GND'), gps.ref, 'GND')).toBe(true);
    for (const pin of ['TX', 'RX'] as const) {
      const net = netByName(netlist, `${gps.ref}_${pin}`)!;
      expect(onNet(net, gps.ref, pin)).toBe(true);
      const mcuConn = net.connections.find((c) => c.component === mcu.ref)!;
      expect(mcu.pins.find((p) => p.id === mcuConn.pin)?.role).toBe('GPIO'); // the stated limit: GPIO-role, no uart-typed pin model
    }
    // uart is exempt from the audit (MCU-intrinsic + not an audited field): no unaccounted line either way
    expect(unaccountedIo).toEqual([]);
    const rail = results.find((r) => r.id === CHECK_CONSTRAINT_SUPPLY_RAIL)!;
    expect(rail.status).toBe('satisfied');
    expect(rail.detail).toContain('NEO-6M: 3.3V ok');
    expect(results.find((r) => r.id === CHECK_JOB_FITNESS)?.status).toBe('satisfied');
    expect(validateNetlist(netlist).valid).toBe(true);
    expect(score.violated).toBe(0);
  });
});

describe('reed-switch — served as the bare switch + magnet pair (conv-6 ask; mirrors the BUTTON topology)', () => {
  it('the set lands; active-low with the explicit pull-up; no supply_voltage (passive contacts); digitalIn accounted', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'other',
      ...ESP,
      functions: ['reed-switch'],
      io: { ...DEFAULT_IO, digitalIn: 1 },
    });
    const { bom, netlist, coverage, unaccountedIo, results } = await runOracle(req);

    expect(bom.lines.find((l) => l.mpn === 'REED-SW-MAGNET-SET')?.role).toBe('reed switch + magnet');
    expect(coverage).toEqual([]);
    const reed = netlist.components.find((c) => c.kind === 'reed-switch')!;
    const mcu = netlist.components.find((c) => c.kind === 'mcu')!;
    const resistor = netlist.components.find((c) => c.kind === 'resistor')!;
    // the BUTTON topology verbatim: term2 -> GND, pull-up top -> VCC, one shared signal node
    expect(onNet(netByName(netlist, 'GND'), reed.ref, '2')).toBe(true);
    expect(onNet(netByName(netlist, 'VCC'), resistor.ref, '1')).toBe(true);
    const sig = netByName(netlist, `${reed.ref}_SIGNAL`)!;
    expect(onNet(sig, reed.ref, '1')).toBe(true);
    expect(onNet(sig, resistor.ref, '2')).toBe(true);
    const mcuConn = sig.connections.find((c) => c.component === mcu.ref)!;
    expect(mcu.pins.find((p) => p.id === mcuConn.pin)?.role).toBe('GPIO');
    expect(unaccountedIo).toEqual([]); // digitalIn:1 accounted by the reed-switch entry
    const rail = results.find((r) => r.id === CHECK_CONSTRAINT_SUPPLY_RAIL)!;
    expect(rail.detail).toContain('REED-SW-MAGNET-SET: no supply_voltage');
    expect(rail.status).not.toBe('violated');
  });
});

describe('registry hygiene + the ratified personas relabels (signature scope, exactly three)', () => {
  it('gps template carries no support; reed-switch declares the pull-up (the BUTTON mirror)', () => {
    expect(WIRING_REGISTRY['gps-module']?.kind).toBe('gps');
    expect(WIRING_REGISTRY['gps-module']?.support ?? []).toEqual([]);
    expect(WIRING_REGISTRY['reed-switch']?.kind).toBe('reed-switch');
    expect(WIRING_REGISTRY['reed-switch']?.support?.map((s) => s.category)).toEqual(['resistor']);
  });

  it('the three ratified relabels hold; ids/texts/canary untouched; the three-class span survives', () => {
    const byId = new Map(BRIEF_POOL.map((b) => [b.id, b]));
    expect(byId.get('volume-knob')?.coverage).toBe('covered'); // rotary-encoder served (Increment C)
    expect(byId.get('gps-tracker')?.coverage).toBe('covered'); // gps served (this increment)
    expect(byId.get('soil-logger')?.coverage).toBe('uncovered-catalog'); // soil-moisture: tag exists, unmapped + partless
    expect(byId.get('motor-rover')?.coverage).toBe('uncovered-vocab'); // stays — flagged for the #68 sitting
    expect(BRIEF_POOL.length).toBe(10); // no pool appends (the B-ratified seed-remap hazard)
    expect(CANARY_BRIEF.coverage).toBe('covered');
    expect(new Set(BRIEF_POOL.map((b) => b.coverage)).size).toBe(3); // the span lock's premise, asserted here too
  });
});
