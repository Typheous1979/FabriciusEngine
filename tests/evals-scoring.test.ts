import { describe, it, expect } from 'vitest';
import {
  scoreScenario,
  scoreSuite,
  gate,
  UNSET,
  DEFAULT_THRESHOLDS,
} from '../src/evals/scoring';
import type { ScenarioOutcome, Thresholds } from '../src/evals/scoring';
import type { CheckResult } from '../src/evals/checks';

// M2 increment 4: the scoring core. Three load-bearing properties (the FIRM checkpoint stops here):
//   1. `unknown` is EXCLUDED from the denominator — sparse data neither credits nor penalizes.
//   2. a `violated` deterministic check HARD-CAPS the scenario score to 0 — a high judge mean can
//      never rescue a real mechanical failure (ADR-0004, deterministic tier dominates).
//   3. an `UNSET` threshold is UNGATED — the gate reports `passed: null` ("wired, not green").

function r(status: CheckResult['status'], id: string = status): CheckResult {
  return { id, status, detail: status };
}

describe('scoreScenario — unknown excluded from denominator', () => {
  it('counts only decided checks; unknown does not move the score', () => {
    const score = scoreScenario([r('satisfied', 'a'), r('satisfied', 'b'), r('unknown', 'c'), r('unknown', 'd'), r('unknown', 'e')]);
    expect(score.satisfied).toBe(2);
    expect(score.unknown).toBe(3);
    expect(score.decided).toBe(2); // denominator excludes the 3 unknowns
    expect(score.deterministicScore).toBe(1);
    expect(score.score).toBe(1);
  });

  it('an all-unknown scenario is ungraded (null), not a zero', () => {
    const score = scoreScenario([r('unknown', 'a'), r('unknown', 'b')]);
    expect(score.decided).toBe(0);
    expect(score.deterministicScore).toBeNull();
    expect(score.score).toBeNull();
  });
});

describe('scoreScenario — violated hard-caps the score', () => {
  it('any violation forces score 0 even with a high judge mean', () => {
    const score = scoreScenario([r('satisfied', 'a'), r('satisfied', 'b'), r('satisfied', 'c'), r('violated', 'd')], 0.95);
    expect(score.hardCapped).toBe(true);
    expect(score.judgeMean).toBe(0.95);
    expect(score.score).toBe(0); // judge mean cannot rescue a real mechanical failure
  });

  it('a clean scenario takes the judge mean as its quality score', () => {
    const score = scoreScenario([r('satisfied', 'a'), r('satisfied', 'b')], 0.8);
    expect(score.hardCapped).toBe(false);
    expect(score.score).toBeCloseTo(0.8, 10);
  });

  it('with no decided checks the judge mean stands alone', () => {
    const score = scoreScenario([r('unknown', 'a')], 0.7);
    expect(score.decided).toBe(0);
    expect(score.score).toBeCloseTo(0.7, 10);
  });
});

describe('scoreSuite — per-archetype rollups', () => {
  const outcomes: ScenarioOutcome[] = [
    { scenarioId: 's1', archetype: 'gpio-indicator', score: scoreScenario([r('satisfied'), r('satisfied')]) }, // 1.0
    { scenarioId: 's2', archetype: 'gpio-indicator', score: scoreScenario([r('satisfied'), r('violated')]) }, // 0 (hard-cap)
    { scenarioId: 's3', archetype: 'sensor-logger', score: scoreScenario([r('satisfied')], 0.6) }, // 0.6
    { scenarioId: 's4', archetype: 'sensor-logger', score: scoreScenario([r('unknown')]) }, // null (ungraded)
  ];

  it('rolls up mean score per archetype, ignoring ungraded scenarios', () => {
    const suite = scoreSuite(outcomes);
    const gpio = suite.archetypes.find((a) => a.archetype === 'gpio-indicator');
    const sensor = suite.archetypes.find((a) => a.archetype === 'sensor-logger');

    expect(gpio?.total).toBe(2);
    expect(gpio?.graded).toBe(2);
    expect(gpio?.meanScore).toBeCloseTo(0.5, 10); // (1.0 + 0) / 2
    expect(gpio?.hardCappedCount).toBe(1);

    expect(sensor?.total).toBe(2);
    expect(sensor?.graded).toBe(1); // s4 ungraded, excluded
    expect(sensor?.meanScore).toBeCloseTo(0.6, 10);
  });

  it('overall mean averages the graded scenarios only', () => {
    const suite = scoreSuite(outcomes);
    expect(suite.total).toBe(4);
    expect(suite.graded).toBe(3); // s1, s2, s3
    expect(suite.meanScore).toBeCloseTo((1.0 + 0 + 0.6) / 3, 10);
  });

  it('a suite with no graded scenarios has a null mean', () => {
    const suite = scoreSuite([{ scenarioId: 'x', archetype: 'a', score: scoreScenario([r('unknown')]) }]);
    expect(suite.graded).toBe(0);
    expect(suite.meanScore).toBeNull();
  });
});

describe('gate — UNSET thresholds are ungated', () => {
  const outcomes: ScenarioOutcome[] = [
    { scenarioId: 's1', archetype: 'a', score: scoreScenario([r('satisfied'), r('satisfied')]) }, // 1.0
    { scenarioId: 's2', archetype: 'a', score: scoreScenario([r('satisfied'), r('violated')]) }, // 0
  ];
  const suite = scoreSuite(outcomes);

  it('all-UNSET thresholds -> passed is null (wired, not green)', () => {
    const result = gate(suite, outcomes, DEFAULT_THRESHOLDS);
    expect(result.passed).toBeNull();
    expect(DEFAULT_THRESHOLDS.minScenarioScore).toBe(UNSET);
    expect(DEFAULT_THRESHOLDS.minSuiteMean).toBe(UNSET);
  });

  it('a set suite-mean threshold gates: below -> false', () => {
    const t: Thresholds = { minScenarioScore: UNSET, minSuiteMean: 0.8 };
    const result = gate(suite, outcomes, t); // suite mean is 0.5
    expect(result.passed).toBe(false);
  });

  it('a set suite-mean threshold gates: at/above -> true', () => {
    const t: Thresholds = { minScenarioScore: UNSET, minSuiteMean: 0.4 };
    expect(gate(suite, outcomes, t).passed).toBe(true); // 0.5 >= 0.4
  });

  it('a set per-scenario floor fails when any graded scenario is below it (hard-capped scenario)', () => {
    const t: Thresholds = { minScenarioScore: 0.5, minSuiteMean: UNSET };
    const result = gate(suite, outcomes, t); // s2 scored 0 < 0.5
    expect(result.passed).toBe(false);
  });
});
