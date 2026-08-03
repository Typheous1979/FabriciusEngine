// Power connections fail closed (#22 — POWER SAFETY, first increment). A proven-incompatible power tie
// is NOT emitted; it is recorded as a structured WithheldPowerConnection and surfaced in a distinct
// novice-visible "Power connections not generated" section. Three-valued: satisfied emits; violated and
// unknown withhold (unknown is not permission to guess). Conservation (P1) is preserved: a withheld part
// stays in the BOM and is surfaced. Fixtures only; network-free.

import { describe, it, expect } from 'vitest';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import type { ComponentSearchProvider } from '../src/modules/search/component-search-provider';
import { applyRequirementsDefaults, DEFAULT_IO } from '../src/shared/models';
import type { Part } from '../src/shared/models';
import type { Netlist, Net } from '../src/shared/models/netlist';
import { renderArtifactText } from '../src/presentation/render-text';
import { makeCheckContext } from '../src/checks/context';
import { netlistGraph, CHECK_NETLIST_GRAPH } from '../src/checks/structural';

const recommender = new TrivialRecommender();
const fixtures = new FixtureComponentSearchProvider();

const UNO_5V = { mcu: { family: 'atmega328-arduino' as const }, supply: { railVolts: 5, source: 'usb' as const } };
const PICO_3V3 = { mcu: { family: 'rp2040' as const }, supply: { railVolts: 3.3, source: 'usb' as const } };

const onVcc = (netlist: Netlist, ref: string): boolean =>
  Boolean(netlist.nets.find((n) => n.name === 'VCC')?.connections.some((c) => c.component === ref && c.pin === 'VCC'));

/** Slice the novice-visible withheld-power section out of the rendered artifact. */
function withheldSection(text: string): string {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.includes('Power connections not generated'));
  if (start === -1) return '';
  let end = start + 1;
  while (end < lines.length && lines[end].trim() !== '') end += 1;
  return lines.slice(start, end).join('\n');
}

describe('violated: a proven-incompatible 3.3V part on a 5V rail is withheld, recorded, surfaced', () => {
  const cases = [
    { name: 'NEO-6M', fn: 'gps', io: { uart: 1 }, kind: 'gps' },
    { name: 'MICROSD-SPI-MOD', fn: 'sd-storage', io: { spi: 1 }, kind: 'sdcard' },
    { name: 'DS3231-MOD', fn: 'rtc', io: { i2c: 1 }, kind: 'rtc' },
  ] as const;

  for (const c of cases) {
    it(`${c.name} (${c.fn}): no direct VCC tie; a violated WithheldPowerConnection; still in the BOM`, async () => {
      const req = applyRequirementsDefaults({
        projectType: 'sensor-logger',
        ...UNO_5V,
        functions: [c.fn],
        io: { ...DEFAULT_IO, ...c.io },
      });
      const result = await recommender.recommend(req, fixtures);
      const part = result.netlist.components.find((x) => x.kind === c.kind)!;

      // fail closed: the incompatible power connection is NOT emitted
      expect(onVcc(result.netlist, part.ref)).toBe(false);

      // a structured, three-valued withheld record with endpoints, voltages, reason, resolutionKind
      const w = (result.withheldPower ?? []).find((r) => r.destComponent === part.ref && r.destPin === 'VCC')!;
      expect(w).toBeDefined();
      expect(w.status).toBe('violated');
      expect(w.destAcceptedVoltage).toBe(3.3);
      expect(w.sourceVoltage).toContain(5);
      expect(w.resolutionKind).toBe('compatible-rail-required');
      expect(w.reason).toBeTruthy();

      // conservation (P1): the part is NOT silently dropped
      expect(result.bom.lines.some((l) => l.mpn === c.name)).toBe(true);

      // surfaced in the novice-visible section, naming the part and the mismatch
      const section = withheldSection(renderArtifactText(result));
      expect(section).toContain('Power connections not generated');
      expect(section).toContain(c.name);
      expect(section).toContain('3.3');
      expect(section).toContain('5');
      // never the forbidden endorsement language, in THIS section
      for (const forbidden of ['safe', 'validated', 'electrically correct']) {
        expect(section.toLowerCase()).not.toContain(forbidden);
      }
    });
  }
});

describe('unknown: a powered part whose voltage is unavailable is withheld (not guessed), on a known rail', () => {
  const noVoltageSensor: Part = {
    mpn: 'NOVOLT-SENSOR',
    manufacturer: 'Test',
    description: 'powered sensor with no supply_voltage on record',
    category: 'Temperature Sensors',
    provider: 'test',
    providerPartId: 'fx-novolt',
    attributes: [],
  };
  const unknownProvider: ComponentSearchProvider = {
    search: (q) => fixtures.search(q),
    getByMpn: (m) => fixtures.getByMpn(m),
    resolveExact: (n) => fixtures.resolveExact(n),
    searchByCategory: async (cat) => (cat === 'temperature-sensor' ? [noVoltageSensor] : fixtures.searchByCategory(cat)),
  };

  it('withheld as unknown; resolutionKind voltage-data-required; unknown-worded section; still in BOM', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'sensor-logger',
      ...PICO_3V3,
      functions: ['temperature'],
      io: { ...DEFAULT_IO, digitalIn: 1 },
    });
    const result = await recommender.recommend(req, unknownProvider);
    const sensor = result.netlist.components.find((x) => x.kind === 'sensor')!;

    expect(onVcc(result.netlist, sensor.ref)).toBe(false); // unknown is not permission to guess
    const w = (result.withheldPower ?? []).find((r) => r.destComponent === sensor.ref && r.destPin === 'VCC')!;
    expect(w).toBeDefined();
    expect(w.status).toBe('unknown');
    expect(w.destAcceptedVoltage).toBeUndefined();
    expect(w.resolutionKind).toBe('voltage-data-required');
    expect(result.bom.lines.some((l) => l.mpn === 'NOVOLT-SENSOR')).toBe(true);

    const section = withheldSection(renderArtifactText(result));
    expect(section.toLowerCase()).toContain('could not be determined');
  });
});

describe('satisfied: a compatible 3.3V part on a 3.3V rail still connects (no withholding, no section)', () => {
  it('NEO-6M on a 3.3V Pico rail emits the VCC tie and produces no withheld record', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'sensor-logger',
      ...PICO_3V3,
      functions: ['gps'],
      io: { ...DEFAULT_IO, uart: 1 },
    });
    const result = await recommender.recommend(req, fixtures);
    const gps = result.netlist.components.find((x) => x.kind === 'gps')!;
    expect(onVcc(result.netlist, gps.ref)).toBe(true);
    expect(result.withheldPower ?? []).toHaveLength(0);
    expect(renderArtifactText(result)).not.toContain('Power connections not generated');
    // the standing disclaimer is never dropped
    expect(renderArtifactText(result)).toContain('Unverified suggestion');
  });
});

describe('validation seam: a withheld VCC pin does not read as a floating-power-pin violation', () => {
  it('netlist-graph is not violated by the withheld NEO-6M VCC pin (reconciliation end to end)', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'sensor-logger',
      ...UNO_5V,
      functions: ['gps'],
      io: { ...DEFAULT_IO, uart: 1 },
    });
    const result = await recommender.recommend(req, fixtures);
    const graph = result.claims.find((c) => c.verifierId === CHECK_NETLIST_GRAPH)!;
    expect(graph.status).not.toBe('violated');
  });
});

describe('structural reconciliation: suppress ONLY the exact withheld pin; unrelated floating pins still fail', () => {
  const powered = (ref: string): Netlist['components'][number] => ({
    ref,
    kind: 'sensor',
    mpn: `MPN-${ref}`,
    provider: 'test',
    pins: [
      { id: 'VCC', name: 'VCC', role: 'power' },
      { id: 'GND', name: 'GND', role: 'GND' },
    ],
  });
  const gndNet = (refs: string[]): Net => ({ name: 'GND', connections: refs.map((r) => ({ component: r, pin: 'GND' })) });
  const ctxFor = (netlist: Netlist, withheld: Array<{ component: string; pin: string }>) =>
    makeCheckContext({
      requirements: applyRequirementsDefaults({}),
      bom: { lines: [] },
      netlist,
      parts: new Map(),
      withheldPowerPins: withheld,
    });

  it('an unsuppressed floating power pin is violated', () => {
    const netlist: Netlist = { components: [powered('U9')], nets: [gndNet(['U9'])] };
    const r = netlistGraph(ctxFor(netlist, []));
    expect(r.status).toBe('violated');
    expect(r.detail).toContain('floating power pin U9.VCC');
  });

  it('the exact withheld (component, pin) is suppressed', () => {
    const netlist: Netlist = { components: [powered('U9')], nets: [gndNet(['U9'])] };
    const r = netlistGraph(ctxFor(netlist, [{ component: 'U9', pin: 'VCC' }]));
    expect(r.status).toBe('satisfied');
  });

  it('an UNRELATED floating power pin still fails even when another pin is withheld', () => {
    const netlist: Netlist = { components: [powered('U9'), powered('U8')], nets: [gndNet(['U9', 'U8'])] };
    const r = netlistGraph(ctxFor(netlist, [{ component: 'U9', pin: 'VCC' }]));
    expect(r.status).toBe('violated');
    expect(r.detail).toContain('floating power pin U8.VCC');
    expect(r.detail).not.toContain('U9.VCC');
  });
});
