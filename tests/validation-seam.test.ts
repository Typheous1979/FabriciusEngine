// Validation seam (ADR-0014): RecommendationResult carries tier-labeled claims; the CheckResult ->
// ValidationClaim mapping round-trips every status; validateArtifact reuses the shared src/checks/
// layer (no rule reimplemented) and maps a real violation to a violated claim.

import { describe, it, expect } from 'vitest';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { toClaim, validateArtifact } from '../src/modules/recommend/validate';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { applyRequirementsDefaults } from '../src/shared/models/requirements';
import type { BillOfMaterials } from '../src/shared/models/bom';
import type { Netlist } from '../src/shared/models/netlist';

describe('validation seam (ADR-0014)', () => {
  it('RecommendationResult carries tier-labeled structural claims', async () => {
    const req = applyRequirementsDefaults({
      projectType: 'indicator-display',
      mcu: { family: 'esp32' },
      supply: { railVolts: 3.3, source: 'usb' },
      functions: ['display-led'],
    });
    const result = await new TrivialRecommender().recommend(req, new FixtureComponentSearchProvider());
    expect(Array.isArray(result.claims)).toBe(true);
    expect(result.claims.length).toBeGreaterThan(0);
    for (const c of result.claims) {
      expect(c.tier).toBe('structural');
      expect(typeof c.verifierId).toBe('string');
      expect(typeof c.scope).toBe('string');
      expect(['satisfied', 'violated', 'unknown']).toContain(c.status);
    }
    // a clean gpio-indicator design: the applicable structural checks all pass (none violated)
    expect(result.claims.some((c) => c.verifierId === 'netlist-graph')).toBe(true);
    expect(result.claims.every((c) => c.status !== 'violated')).toBe(true);
  });

  it('toClaim round-trips each status (satisfied / violated / unknown)', () => {
    expect(toClaim({ id: 'netlist-graph', status: 'satisfied', detail: 'd1' })).toEqual({
      verifierId: 'netlist-graph', tier: 'structural', status: 'satisfied', scope: 'd1',
    });
    expect(toClaim({ id: 'pullup-present', status: 'violated', detail: 'd2' })).toEqual({
      verifierId: 'pullup-present', tier: 'structural', status: 'violated', scope: 'd2',
    });
    expect(toClaim({ id: 'led-resistor-value', status: 'unknown', detail: 'd3' })).toEqual({
      verifierId: 'led-resistor-value', tier: 'structural', status: 'unknown', scope: 'd3',
    });
  });

  it('validateArtifact maps a real violation to a violated claim (I2C bus declared, no pull-up)', async () => {
    const req = applyRequirementsDefaults({
      mcu: { family: 'esp32' },
      supply: { railVolts: 3.3, source: 'usb' },
      io: { digitalIn: 0, digitalOut: 0, analogIn: 0, pwmOut: 0, i2c: 1, spi: 0, uart: 0 },
      functions: [],
    });
    const bom: BillOfMaterials = {
      lines: [{ mpn: 'ESP32-WROOM-32', provider: 'fixture', quantity: 1, role: 'mcu' }],
    };
    const netlist: Netlist = {
      components: [
        {
          ref: 'U1',
          kind: 'mcu',
          mpn: 'ESP32-WROOM-32',
          provider: 'fixture',
          pins: [{ id: 'VCC', name: 'VCC', role: 'power' }, { id: 'GND', name: 'GND', role: 'GND' }],
        },
      ],
      nets: [
        { name: 'VCC', connections: [{ component: 'U1', pin: 'VCC' }] },
        { name: 'GND', connections: [{ component: 'U1', pin: 'GND' }] },
      ],
    };
    const claims = await validateArtifact(req, bom, netlist, new FixtureComponentSearchProvider());
    const pullup = claims.find((c) => c.verifierId === 'pullup-present');
    expect(pullup).toBeDefined();
    expect(pullup?.status).toBe('violated');
    expect(pullup?.tier).toBe('structural');
  });
});
