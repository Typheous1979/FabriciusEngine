// Scenario scoring (M2 increment 4). The deterministic tier DOMINATES (ADR-0004):
//   - `unknown` results are excluded from the denominator (sparse data neither credits nor penalizes);
//   - any `violated` result HARD-CAPS the scenario to 0 — a high judge mean can never rescue a real
//     mechanical failure;
//   - a clean scenario (no violations) takes the judge mean as its quality score; with no judge yet
//     (increment 5+ builds it) a clean scenario scores its deterministic fraction (1.0).
// Pure and synchronous; the judge mean is passed in as a plain number so this is fully testable
// before any judge exists.

import type { CheckResult } from '../checks/types';

export interface ScenarioScore {
  satisfied: number;
  violated: number;
  unknown: number;
  decided: number; // satisfied + violated — the denominator (unknown excluded)
  deterministicScore: number | null; // satisfied / decided, or null when nothing was decided
  judgeMean: number | null; // pass-through of the judge aggregate; null until a judge runs
  hardCapped: boolean; // any violated check present
  score: number | null; // final scenario score in [0,1], or null when ungraded
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

export function scoreScenario(
  results: readonly CheckResult[],
  judgeMean: number | null = null,
): ScenarioScore {
  let satisfied = 0;
  let violated = 0;
  let unknown = 0;
  for (const res of results) {
    if (res.status === 'satisfied') satisfied += 1;
    else if (res.status === 'violated') violated += 1;
    else unknown += 1;
  }

  const decided = satisfied + violated;
  const deterministicScore = decided > 0 ? satisfied / decided : null;
  const hardCapped = violated > 0;
  const judge = judgeMean === null ? null : clamp01(judgeMean);

  let score: number | null;
  if (hardCapped) {
    score = 0; // a real mechanical failure cannot be rescued by the judge
  } else {
    // No violations: the deterministic gate is 1.0 (clean) or 1.0 by default when nothing decided.
    const gateValue = decided > 0 ? (deterministicScore as number) : 1;
    if (judge !== null) {
      score = gateValue * judge;
    } else {
      score = decided > 0 ? gateValue : null; // no judge + nothing decided => ungraded
    }
  }

  return { satisfied, violated, unknown, decided, deterministicScore, judgeMean: judge, hardCapped, score };
}
