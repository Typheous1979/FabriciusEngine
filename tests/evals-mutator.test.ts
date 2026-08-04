// INTENT SHIFT (final operator review of PR #93): part-specific supply evidence now requires
// EXACT controller identity, so a fixture asserting the rail check SATISFIED must name the
// board it was always about. Family-only behavior (honest unknown) is covered by
// tests/exact-identity-invariant.test.ts.
import { describe, it, expect, beforeAll } from 'vitest';
import { MUTATIONS, generateNegativeControls, runCalibration } from '../src/evals';
import { makeCheckContext, runChecks, ALL_CHECKS } from '../src/evals';
import type { GoodArtifact } from '../src/evals';
import type { Part, CalibrationItem } from '../src/evals';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { applyRequirementsDefaults } from '../src/shared/models';

// M2 increment 8: the deterministic MUTATOR. Each mutation mechanically breaks a known-good artifact
// to target ONE specific check — proving (oracle-integrity rule 4) that the negative controls the
// calibration set relies on are actually CAUGHT. The mutator is loop-built; the human reviews its
// output and commits approved controls into evals/calibration/ (increment 9 / human-gated).

const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();

const goodReq = applyRequirementsDefaults({
  projectType: 'sensor-logger',
  mcu: { family: 'esp32', part: 'ESP32-WROOM-32' },
  supply: { railVolts: 3.3, source: 'usb' },
  functions: ['temperature', 'humidity', 'display-led'],
});

let good: GoodArtifact;

beforeAll(async () => {
  const { bom, netlist } = await recommender.recommend(goodReq, provider);
  good = { id: 'good-sensor-led', requirements: goodReq, bom, netlist };
});

async function resolveAll(item: { bom: CalibrationItem['bom']; netlist: CalibrationItem['netlist'] }): Promise<Map<string, Part>> {
  const mpns = new Set<string>();
  item.bom.lines.forEach((l) => mpns.add(l.mpn));
  item.netlist.components.forEach((c) => {
    if (c.mpn !== undefined) mpns.add(c.mpn);
  });
  const map = new Map<string, Part>();
  for (const mpn of mpns) {
    const p = await provider.getByMpn(mpn);
    if (p) map.set(mpn, p);
  }
  return map;
}

async function statusOf(item: CalibrationItem, checkId: string): Promise<string | undefined> {
  const parts = await resolveAll(item);
  const ctx = makeCheckContext({ requirements: item.requirements, bom: item.bom, netlist: item.netlist, parts });
  return runChecks(ALL_CHECKS, ctx).find((r) => r.id === checkId)?.status;
}

describe('the good baseline does not trip any targeted check', () => {
  it('every mutation target is satisfied on the un-mutated good artifact', async () => {
    for (const m of MUTATIONS) {
      const baseline: CalibrationItem = { id: good.id, label: 'good', requirements: good.requirements, bom: good.bom, netlist: good.netlist };
      expect(await statusOf(baseline, m.targetCheckId), `${m.targetCheckId} should start satisfied`).toBe('satisfied');
    }
  });
});

describe('each mutation trips exactly its targeted check', () => {
  it('produces a labeled "bad" control with mutation provenance', () => {
    for (const m of MUTATIONS) {
      const control = m.mutate(good);
      expect(control.label).toBe('bad');
      expect(control.mutationOf).toBe('good-sensor-led');
      expect(control.id).toContain('good-sensor-led');
    }
  });

  for (const m of MUTATIONS) {
    it(`${m.name} -> ${m.targetCheckId} VIOLATED`, async () => {
      const control = m.mutate(good);
      expect(await statusOf(control, m.targetCheckId)).toBe('violated');
    });
  }
});

describe('wrong-category control is a clean, resolvable job-fitness violation', () => {
  it('swaps a multi-function part for a wrong-category one: job-fitness violated, but the part still resolves', async () => {
    const m = MUTATIONS.find((x) => x.name === 'wrong-category');
    expect(m, 'a wrong-category mutation must exist targeting job-fitness').toBeDefined();
    expect(m?.targetCheckId).toBe('job-fitness');

    const control = m!.mutate(good);
    // job-fitness fails (the swapped-in part cannot cover the humidity tag)...
    expect(await statusOf(control, 'job-fitness')).toBe('violated');
    // ...but it is a CATEGORY mismatch, not an unresolvable/structural break:
    expect(await statusOf(control, 'parts-resolvable')).toBe('satisfied');
    expect(await statusOf(control, 'netlist-graph')).toBe('satisfied');
  });
});

describe('negative controls are all caught by calibration (NCFR = 1)', () => {
  it('every generated control scores 0 (hard-capped) and is failed; the good item passes', async () => {
    const controls = generateNegativeControls(good);
    const goodItem: CalibrationItem = { id: good.id, label: 'good', requirements: good.requirements, bom: good.bom, netlist: good.netlist };

    const run = await runCalibration({ provider, items: [goodItem, ...controls], threshold: 0.5 });

    expect(run.metrics.negativeControlFailureRate).toBe(1); // every bad design caught
    expect(run.metrics.confusion.fp).toBe(0); // no negative control slipped through
    expect(run.metrics.confusion.tp).toBe(1); // the good item passed
    for (const o of run.outcomes.filter((x) => x.label === 'bad')) {
      expect(o.score).toBe(0);
      expect(o.predicted).toBe('fail');
    }
  });
});
