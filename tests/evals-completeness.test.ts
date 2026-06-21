import { describe, it, expect, beforeAll } from 'vitest';
import {
  nonTargetedControls,
  runCalibration,
  completenessFrom,
  RULES,
  NOT_EVALUATED_RULE_IDS,
  applicableRuleIds,
  makeCheckContext,
} from '../src/evals';
import type { GoodArtifact } from '../src/evals';
import { TrivialRecommender } from '../src/modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../src/modules/search/fixture-provider';
import { applyRequirementsDefaults } from '../src/shared/models';

// Redesign increment 6: (a) NON-TARGETED controls probe rule-set COMPLETENESS (not just per-rule
// soundness) — a control that passes EVERY rule is an honest coverage gap, surfaced not hidden;
// (b) constraint-form-factor + constraint-budget are perpetual `unknown`, so they are DROPPED from the
// scored rule set and reported as "not evaluated in v1".

const recommender = new TrivialRecommender();
const provider = new FixtureComponentSearchProvider();
let good: GoodArtifact;

beforeAll(async () => {
  const req = applyRequirementsDefaults({
    projectType: 'sensor-logger',
    mcu: { family: 'esp32' },
    supply: { railVolts: 3.3, source: 'usb' },
    functions: ['temperature', 'display-led'],
  });
  const { bom, netlist } = await recommender.recommend(req, provider);
  good = { id: 'good-sensor-led', requirements: req, bom, netlist };
});

describe('form-factor + budget are dropped from the scored rule set', () => {
  it('RULES no longer contains the perpetual-unknown constraints', () => {
    const ids = RULES.map((r) => r.id);
    expect(ids).not.toContain('constraint-form-factor');
    expect(ids).not.toContain('constraint-budget');
  });

  it('they are listed as "not evaluated in v1"', () => {
    expect(NOT_EVALUATED_RULE_IDS).toContain('constraint-form-factor');
    expect(NOT_EVALUATED_RULE_IDS).toContain('constraint-budget');
  });

  it('even when requested, neither produces a scored result', () => {
    const ctx = makeCheckContext({
      requirements: applyRequirementsDefaults({
        constraints: [{ kind: 'form-factor', value: 'altoids tin' }, { kind: 'budget', maxUsd: 20 }],
      }),
      bom: { lines: [] },
      netlist: { components: [], nets: [] },
      parts: new Map(),
    });
    const ids = applicableRuleIds(ctx);
    expect(ids).not.toContain('constraint-form-factor');
    expect(ids).not.toContain('constraint-budget');
  });
});

describe('non-targeted completeness probe', () => {
  it('surfaces a coverage gap: a spurious-part control passes every rule (escapes)', async () => {
    const controls = nonTargetedControls(good);
    expect(controls.length).toBeGreaterThanOrEqual(2);

    const run = await runCalibration({ provider, items: controls, threshold: 0.5 });
    const probe = completenessFrom(run.outcomes);

    // The spurious extra part is caught by NO rule -> it escapes (the honest gap).
    expect(probe.escapedIds.some((id) => id.includes('spurious'))).toBe(true);
    // ...but a structural breakage IS caught, so the probe is neither 0 nor 1 here.
    expect(probe.caught).toBeGreaterThanOrEqual(1);
    expect(probe.escaped).toBeGreaterThanOrEqual(1);
    expect(probe.caughtRate).toBeCloseTo(probe.caught / probe.total, 10);
  });
});
