import { describe, it, expect } from 'vitest';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { applyRequirementsDefaults, validateBom, validateNetlist } from '../src/shared/models';

// M1 end-to-end slice: a frozen Requirements -> {bom, netlist} that VALIDATES AGAINST SCHEMA.
// This is the M1 acceptance bar. Semantic quality (are these the *right* parts / is the wiring
// correct?) is explicitly OUT of scope here — that is M3, behind the M2 eval harness. The extra
// assertions below are deterministic *structural* checks (real/resolvable parts, no dangling pin
// references, BOM completeness), not quality judgments.

const provider = new FixtureComponentSearchProvider();
const recommender = new TrivialRecommender();

const sensorLoggerReq = applyRequirementsDefaults({
  projectType: 'sensor-logger',
  mcu: { family: 'esp32' },
  supply: { railVolts: 3.3, source: 'usb' },
  functions: ['temperature', 'display-led'],
  constraints: [{ kind: 'budget', maxUsd: 30 }],
});

describe('TrivialRecommender.recommend (M1 end-to-end)', () => {
  it('produces a BOM + Netlist that validate against schema', async () => {
    const { bom, netlist } = await recommender.recommend(sensorLoggerReq, provider);

    // THE acceptance bar for M1.
    expect(validateBom(bom).valid).toBe(true);
    expect(validateNetlist(netlist).valid).toBe(true);
  });

  it('selects real, catalog-resolvable parts via the deterministic mapping', async () => {
    const { bom } = await recommender.recommend(sensorLoggerReq, provider);
    const mpns = bom.lines.map((l) => l.mpn);

    // Catalog-driven mapping (ADR-0014): MCU + temperature sensor + LED + its resistor. Temperature now
    // resolves via the controlled vocabulary to the temperature-sensor DS18B20 (exact-fit, first allowed
    // category), NOT the temp+humidity DHT22 the retired free-text FUNCTION_QUERIES picked first.
    expect(mpns).toContain('ESP32-WROOM-32');
    expect(mpns).toContain('DS18B20');
    expect(mpns).toContain('WP7113ID');
    expect(mpns).toContain('CF14JT220R');

    // Every BOM line references a part that actually resolves in the catalog (real & resolvable).
    for (const line of bom.lines) {
      const part = await provider.getByMpn(line.mpn);
      expect(part).not.toBeNull();
      expect(line.provider).toBe(part?.provider);
    }
  });

  it('emits an internally-consistent netlist (no dangling component/pin references)', async () => {
    const { netlist } = await recommender.recommend(sensorLoggerReq, provider);
    const byRef = new Map(netlist.components.map((c) => [c.ref, c]));

    for (const net of netlist.nets) {
      for (const conn of net.connections) {
        const comp = byRef.get(conn.component);
        expect(comp, `net ${net.name} references missing component ${conn.component}`).toBeDefined();
        expect(
          comp?.pins.some((p) => p.id === conn.pin),
          `net ${net.name} references missing pin ${conn.component}.${conn.pin}`,
        ).toBe(true);
      }
    }
  });

  it('keeps the BOM complete: every netlist part appears in the BOM', async () => {
    const { bom, netlist } = await recommender.recommend(sensorLoggerReq, provider);
    const bomMpns = new Set(bom.lines.map((l) => l.mpn));
    for (const comp of netlist.components) {
      if (comp.mpn !== undefined) {
        expect(bomMpns.has(comp.mpn), `netlist part ${comp.mpn} missing from BOM`).toBe(true);
      }
    }
  });

  it('reasons in prose before serializing (ADR-0010 shape)', async () => {
    const plan = await recommender.plan(sensorLoggerReq, provider);
    expect(typeof plan.rationale).toBe('string');
    expect(plan.rationale.length).toBeGreaterThan(0);
    // plan() is the prose-then-serialize step; recommend() returns the {bom, netlist} subset.
    expect(plan.bom).toEqual((await recommender.recommend(sensorLoggerReq, provider)).bom);
  });

  it('returns schema-valid (empty) artifacts for a degenerate Requirements', async () => {
    const bare = applyRequirementsDefaults({ projectType: 'other', mcu: { family: 'none' } });
    const { bom, netlist } = await recommender.recommend(bare, provider);
    expect(validateBom(bom).valid).toBe(true);
    expect(validateNetlist(netlist).valid).toBe(true);
    expect(bom.lines).toEqual([]);
    expect(netlist.components).toEqual([]);
  });
});
