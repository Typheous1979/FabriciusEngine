// Thresholds + gating (M2 increment 4). Thresholds come from the human-authored, write-locked
// `evals/` (the io/ loader in increment 6 reads them; here we define the shape + the gate logic).
// An UNSET threshold is UNGATED: when every threshold is UNSET the gate reports `passed: null` — the
// "wired, not green" state that keeps CI green before the human runs calibration and sets numbers.

import type { SuiteScore, ScenarioOutcome } from './suite-score';

/** Sentinel for a threshold that has not been calibrated yet. UNSET => that dimension is ungated. */
export const UNSET = 'UNSET' as const;
export type Threshold = number | typeof UNSET;

export interface Thresholds {
  minScenarioScore: Threshold; // floor every graded scenario must meet
  minSuiteMean: Threshold; // floor the overall suite mean must meet
}

/** Default: nothing calibrated. The gate is wired but ungated until the human sets numbers. */
export const DEFAULT_THRESHOLDS: Thresholds = {
  minScenarioScore: UNSET,
  minSuiteMean: UNSET,
};

export interface GateResult {
  passed: boolean | null; // null = ungated ("wired, not green")
  reasons: string[];
}

export function gate(
  suite: SuiteScore,
  outcomes: readonly ScenarioOutcome[],
  thresholds: Thresholds = DEFAULT_THRESHOLDS,
): GateResult {
  const reasons: string[] = [];
  let gated = false;
  let passed = true;

  if (thresholds.minSuiteMean !== UNSET) {
    gated = true;
    const ok = suite.meanScore !== null && suite.meanScore >= thresholds.minSuiteMean;
    if (!ok) {
      passed = false;
      reasons.push(
        `suite mean ${suite.meanScore === null ? 'null' : suite.meanScore.toFixed(3)} < minSuiteMean ${thresholds.minSuiteMean}`,
      );
    }
  }

  if (thresholds.minScenarioScore !== UNSET) {
    gated = true;
    const floor = thresholds.minScenarioScore;
    const below = outcomes.filter((o) => o.score.score !== null && o.score.score < floor);
    if (below.length > 0) {
      passed = false;
      reasons.push(`${below.length} scenario(s) below minScenarioScore ${floor}: ${below.map((o) => o.scenarioId).join(', ')}`);
    }
  }

  if (!gated) {
    return { passed: null, reasons: ['all thresholds UNSET — gate wired, not green'] };
  }
  if (passed) {
    reasons.push('all set thresholds met');
  }
  return { passed, reasons };
}
