// M3 increment 2 — the discriminating test promised in increment 1. The trivial recommender must wire
// I²C bus pull-ups when the design declares an I²C bus (req.io.i2c > 0), so an otherwise-correct I²C
// design satisfies the pullup-present rule and scores 1.0. The companion regression assertion proves a
// NON-I²C design (io.i2c:0, e.g. gi-golden) is left completely unperturbed by the change.

import { describe, it, expect } from 'vitest';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import type { ComponentSearchProvider } from '../src/modules/search/component-search-provider';
import { applyRequirementsDefaults, type Requirements } from '../src/shared/models/requirements';
import type { BillOfMaterials } from '../src/shared/models/bom';
import type { Netlist } from '../src/shared/models/netlist';
import type { Part } from '../src/shared/models/part';
import { makeCheckContext } from '../src/evals/checks/context';
import { runRules, applicableRuleIds } from '../src/evals/checks/rule';
import { scoreScenario } from '../src/evals/scoring/scenario-score';
import { CHECK_PULLUP_PRESENT } from '../src/evals/checks/value';

async function resolveParts(
  provider: ComponentSearchProvider,
  bom: BillOfMaterials,
  netlist: Netlist,
): Promise<Map<string, Part>> {
  const mpns = new Set<string>();
  bom.lines.forEach((l) => mpns.add(l.mpn));
  netlist.components.forEach((c) => {
    if (c.mpn !== undefined) mpns.add(c.mpn);
  });
  const map = new Map<string, Part>();
  for (const mpn of mpns) {
    const part = await provider.getByMpn(mpn);
    if (part) map.set(mpn, part);
  }
  return map;
}

async function recommendAndScore(req: Requirements) {
  const provider = new FixtureComponentSearchProvider();
  const { bom, netlist } = await new TrivialRecommender().recommend(req, provider);
  const parts = await resolveParts(provider, bom, netlist);
  const ctx = makeCheckContext({ requirements: req, bom, netlist, parts });
  const results = runRules(ctx);
  return { bom, netlist, results, applicable: applicableRuleIds(ctx), score: scoreScenario(results) };
}

// gi-i2c-golden's Requirements: an indicator-display that also exposes a 1× I²C bus.
const i2cDesign = applyRequirementsDefaults({
  projectType: 'indicator-display',
  mcu: { family: 'esp32' },
  supply: { railVolts: 3.3, source: 'usb' },
  io: { i2c: 1 } as Requirements['io'],
  functions: ['display-led'],
  constraints: [],
});

// gi-golden's Requirements: the SAME indicator design with NO I²C bus (must stay unperturbed).
const noI2cDesign = applyRequirementsDefaults({
  projectType: 'indicator-display',
  mcu: { family: 'esp32' },
  supply: { railVolts: 3.3, source: 'usb' },
  io: {} as Requirements['io'],
  functions: ['display-led'],
  constraints: [],
});

describe('recommender — I²C pull-ups (M3 increment 2)', () => {
  it('wires pull-ups for an I²C design so pullup-present is satisfied (score 1.0, zero violations)', async () => {
    const r = await recommendAndScore(i2cDesign);
    expect(r.applicable).toContain(CHECK_PULLUP_PRESENT); // the rule is in scope (io.i2c > 0)
    expect(r.results.find((x) => x.id === CHECK_PULLUP_PRESENT)!.status).toBe('satisfied');
    expect(r.score.violated).toBe(0);
    expect(r.score.score).toBe(1);
    // The pull-ups are real, resolvable catalog resistors tied to a power net (not invented).
    const resistors = r.netlist.components.filter((c) => c.kind === 'resistor');
    expect(resistors.length).toBeGreaterThanOrEqual(3); // 1 LED series + 2 I²C pull-ups (SDA, SCL)
  });

  it('leaves a non-I²C design completely unperturbed (io.i2c:0 → no pull-up, still 1.0)', async () => {
    const r = await recommendAndScore(noI2cDesign);
    expect(r.applicable).not.toContain(CHECK_PULLUP_PRESENT); // rule N/A when no I²C bus
    expect(r.score.score).toBe(1);
    // Only the single LED series resistor — no I²C pull-ups added, no SDA/SCL pins on the MCU.
    expect(r.netlist.components.filter((c) => c.kind === 'resistor')).toHaveLength(1);
    const mcu = r.netlist.components.find((c) => c.kind === 'mcu')!;
    expect(mcu.pins.some((p) => p.id.startsWith('SDA') || p.id.startsWith('SCL'))).toBe(false);
  });
});
