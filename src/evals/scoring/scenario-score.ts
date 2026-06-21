// Scenario scoring — DETERMINISTIC-ONLY (ADR-0004, ADR-0013). There is no LLM-judge in v1.
//   - `unknown` results are excluded from the denominator (sparse data neither credits nor penalizes);
//   - any `violated` result HARD-CAPS the scenario to 0;
//   - otherwise the score is the deterministic fraction, which — since the only non-`unknown`, non-
//     `violated` status is `satisfied` — is always 1.0 when nothing is violated.
// CONSEQUENCE (ADR-0013): the scenario score is BINARY {0, 1.0} (or `null` when nothing is decided).
// The suite mean therefore moves in quanta of 1/N_scenarios. M3 stall-detection must NOT rely on this
// binary score alone — it also reads the per-scenario `violated` count (summed across the suite) as a
// continuous secondary signal, so within-scenario progress (3 -> 1 violations) is visible. Pure + sync.

import type { CheckResult } from '../../checks/types';

export interface ScenarioScore {
  satisfied: number;
  violated: number; // decided-violation count — the M3 stall-detection secondary signal (ADR-0013 §7)
  unknown: number;
  decided: number; // satisfied + violated — the denominator (unknown excluded)
  deterministicScore: number | null; // satisfied / decided, or null when nothing was decided
  hardCapped: boolean; // any violated check present
  score: number | null; // BINARY: 0 (any violation), 1.0 (clean + decided), or null (all-unknown)
}

export function scoreScenario(results: readonly CheckResult[]): ScenarioScore {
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

  // Binary: a violation -> 0; a clean, decided scenario -> 1.0; nothing decided (all-unknown) -> null.
  const score: number | null = hardCapped ? 0 : decided > 0 ? 1 : null;

  return { satisfied, violated, unknown, decided, deterministicScore, hardCapped, score };
}
