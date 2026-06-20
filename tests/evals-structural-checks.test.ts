import { describe, it, expect } from 'vitest';
import {
  makeCheckContext,
  runChecks,
  STRUCTURAL_CHECKS,
  CHECK_REGISTRY,
  partsResolvable,
  bomCompleteness,
  netlistGraph,
  ledSeriesResistor,
} from '../src/evals/checks';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { applyRequirementsDefaults } from '../src/shared/models';
import type {
  Part,
  BillOfMaterials,
  Netlist,
  Requirements,
  CheckContext,
} from '../src/evals/checks';

// M2 increment 2: the check framework + the 4 ALWAYS-DECIDABLE structural checks. These are pure
// graph/set rules over (requirements, bom, netlist, resolvedParts) returning satisfied | violated
// (never `unknown` — structural truths are always decidable; the `unknown` trichotomy arrives with
// the data-dependent constraint checks in increment 3). Three of these promote the inline assertions
// previously living in tests/recommend.test.ts into reusable, registry-backed checks.

const provider = new FixtureComponentSearchProvider();
const recommender = new TrivialRecommender();

const sensorLoggerReq = applyRequirementsDefaults({
  projectType: 'sensor-logger',
  mcu: { family: 'esp32' },
  supply: { railVolts: 3.3, source: 'usb' },
  functions: ['temperature', 'display-led'],
});

/** Pre-resolve every referenced mpn through the provider so checks stay pure/sync (no IO). */
async function resolveAll(
  bom: BillOfMaterials,
  netlist: Netlist,
  prov: FixtureComponentSearchProvider,
): Promise<Map<string, Part>> {
  const mpns = new Set<string>();
  bom.lines.forEach((l) => mpns.add(l.mpn));
  netlist.components.forEach((c) => {
    if (c.mpn !== undefined) mpns.add(c.mpn);
  });
  const map = new Map<string, Part>();
  for (const mpn of mpns) {
    const p = await prov.getByMpn(mpn);
    if (p) map.set(mpn, p);
  }
  return map;
}

async function contextFor(
  bom: BillOfMaterials,
  netlist: Netlist,
  req: Requirements = sensorLoggerReq,
): Promise<CheckContext> {
  const parts = await resolveAll(bom, netlist, provider);
  return makeCheckContext({ requirements: req, bom, netlist, parts });
}

describe('check framework / registry', () => {
  it('exposes exactly the 4 structural checks, all registered by their result id', async () => {
    const { bom, netlist } = await recommender.recommend(sensorLoggerReq, provider);
    const ctx = await contextFor(bom, netlist);
    const results = runChecks(STRUCTURAL_CHECKS, ctx);

    expect(STRUCTURAL_CHECKS).toHaveLength(4);
    expect(results).toHaveLength(4);
    for (const r of results) {
      expect(CHECK_REGISTRY.has(r.id), `result id ${r.id} not in registry`).toBe(true);
    }
  });

  it('passes every structural check on a well-formed recommender artifact (all satisfied)', async () => {
    const { bom, netlist } = await recommender.recommend(sensorLoggerReq, provider);
    const ctx = await contextFor(bom, netlist);
    for (const r of runChecks(STRUCTURAL_CHECKS, ctx)) {
      expect(r.status, `${r.id}: ${r.detail}`).toBe('satisfied');
    }
  });
});

describe('parts-resolvable', () => {
  it('satisfied when every BOM/netlist mpn resolves', async () => {
    const { bom, netlist } = await recommender.recommend(sensorLoggerReq, provider);
    const ctx = await contextFor(bom, netlist);
    expect(partsResolvable(ctx).status).toBe('satisfied');
  });

  it('violated when a referenced mpn does not resolve in the catalog', async () => {
    const bom: BillOfMaterials = { lines: [{ mpn: 'GHOST-MPN', provider: 'fixture', quantity: 1, role: 'mystery' }] };
    const netlist: Netlist = {
      components: [{ ref: 'U1', kind: 'mcu', mpn: 'GHOST-MPN', pins: [{ id: 'VCC', name: 'VCC', role: 'power' }] }],
      nets: [{ name: 'VCC', connections: [{ component: 'U1', pin: 'VCC' }] }],
    };
    const ctx = await contextFor(bom, netlist);
    expect(partsResolvable(ctx).status).toBe('violated');
  });
});

describe('bom-completeness', () => {
  it('satisfied when every netlist part appears in the BOM', async () => {
    const { bom, netlist } = await recommender.recommend(sensorLoggerReq, provider);
    expect(bomCompleteness(await contextFor(bom, netlist)).status).toBe('satisfied');
  });

  it('violated when a netlist part is missing from the BOM', async () => {
    const bom: BillOfMaterials = { lines: [] };
    const netlist: Netlist = {
      components: [{ ref: 'U1', kind: 'sensor', mpn: 'DHT22', pins: [{ id: 'VCC', name: 'VCC', role: 'power' }] }],
      nets: [{ name: 'VCC', connections: [{ component: 'U1', pin: 'VCC' }] }],
    };
    expect(bomCompleteness(await contextFor(bom, netlist)).status).toBe('violated');
  });
});

describe('netlist-graph', () => {
  it('satisfied for an internally-consistent netlist', async () => {
    const { bom, netlist } = await recommender.recommend(sensorLoggerReq, provider);
    expect(netlistGraph(await contextFor(bom, netlist)).status).toBe('satisfied');
  });

  it('violated on a dangling component reference', async () => {
    const bom: BillOfMaterials = { lines: [] };
    const netlist: Netlist = {
      components: [{ ref: 'U1', kind: 'mcu', pins: [{ id: 'VCC', name: 'VCC', role: 'power' }] }],
      nets: [{ name: 'VCC', connections: [{ component: 'U9', pin: 'VCC' }] }], // U9 does not exist
    };
    expect(netlistGraph(await contextFor(bom, netlist)).status).toBe('violated');
  });

  it('violated on a dangling pin reference', async () => {
    const bom: BillOfMaterials = { lines: [] };
    const netlist: Netlist = {
      components: [{ ref: 'U1', kind: 'mcu', pins: [{ id: 'VCC', name: 'VCC', role: 'power' }] }],
      nets: [{ name: 'VCC', connections: [{ component: 'U1', pin: 'NOPE' }] }], // pin NOPE not on U1
    };
    expect(netlistGraph(await contextFor(bom, netlist)).status).toBe('violated');
  });

  it('violated on an unconnected power/GND pin (floating rail)', async () => {
    const bom: BillOfMaterials = { lines: [] };
    const netlist: Netlist = {
      components: [
        {
          ref: 'U1',
          kind: 'mcu',
          pins: [
            { id: 'VCC', name: 'VCC', role: 'power' },
            { id: 'GND', name: 'GND', role: 'GND' }, // never connected to any net
          ],
        },
      ],
      nets: [{ name: 'VCC', connections: [{ component: 'U1', pin: 'VCC' }] }],
    };
    expect(netlistGraph(await contextFor(bom, netlist)).status).toBe('violated');
  });
});

describe('led-series-resistor (topology)', () => {
  it('satisfied when the LED is driven through a series resistor (GPIO -> R -> LED)', async () => {
    const { bom, netlist } = await recommender.recommend(sensorLoggerReq, provider);
    expect(ledSeriesResistor(await contextFor(bom, netlist)).status).toBe('satisfied');
  });

  it('satisfied vacuously when the design has no LED', async () => {
    const noLedReq = applyRequirementsDefaults({
      projectType: 'sensor-logger',
      mcu: { family: 'esp32' },
      supply: { railVolts: 3.3, source: 'usb' },
      functions: ['temperature'],
    });
    const { bom, netlist } = await recommender.recommend(noLedReq, provider);
    expect(ledSeriesResistor(await contextFor(bom, netlist, noLedReq)).status).toBe('satisfied');
  });

  it('violated when an LED anode is driven directly from a GPIO (no series resistor)', async () => {
    const bom: BillOfMaterials = { lines: [] };
    const netlist: Netlist = {
      components: [
        { ref: 'U1', kind: 'mcu', pins: [{ id: 'GPIO1', name: 'GPIO1', role: 'GPIO' }] },
        {
          ref: 'D1',
          kind: 'led',
          pins: [
            { id: 'A', name: 'anode', role: 'signal' },
            { id: 'K', name: 'cathode', role: 'passive' },
          ],
        },
      ],
      nets: [
        // GPIO wired straight to the LED anode — the classic missing-resistor mistake.
        { name: 'DIRECT', connections: [{ component: 'U1', pin: 'GPIO1' }, { component: 'D1', pin: 'A' }] },
      ],
    };
    expect(ledSeriesResistor(await contextFor(bom, netlist)).status).toBe('violated');
  });
});
