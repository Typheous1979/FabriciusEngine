// Suite scoring (M2 increment 4). Rolls scenario scores up per ARCHETYPE (scenario sets are sized by
// archetype coverage, not a pooled count — ADR/consulting-log oracle-integrity rule 3). Ungraded
// scenarios (score === null, e.g. all-unknown) are excluded from every mean rather than counted as 0.

import type { ScenarioScore } from './scenario-score';

export interface ScenarioOutcome {
  scenarioId: string;
  archetype: string;
  score: ScenarioScore;
}

export interface ArchetypeRollup {
  archetype: string;
  total: number; // scenarios in this archetype
  graded: number; // scenarios with a non-null score
  meanScore: number | null; // mean of graded scores, or null if none graded
  hardCappedCount: number; // scenarios with a violated check
}

export interface SuiteScore {
  archetypes: ArchetypeRollup[];
  total: number;
  graded: number;
  meanScore: number | null;
  totalViolations: number; // sum of decided-violation counts across the suite — the M3 secondary
  // signal (ADR-0013 §7): falls as the recommender fixes violations even while the binary mean is flat.
}

function mean(values: number[]): number | null {
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export function scoreSuite(outcomes: readonly ScenarioOutcome[]): SuiteScore {
  const byArchetype = new Map<string, ScenarioOutcome[]>();
  for (const o of outcomes) {
    const list = byArchetype.get(o.archetype) ?? [];
    list.push(o);
    byArchetype.set(o.archetype, list);
  }

  const archetypes: ArchetypeRollup[] = [];
  for (const [archetype, list] of byArchetype) {
    const graded = list.map((o) => o.score.score).filter((s): s is number => s !== null);
    archetypes.push({
      archetype,
      total: list.length,
      graded: graded.length,
      meanScore: mean(graded),
      hardCappedCount: list.filter((o) => o.score.hardCapped).length,
    });
  }

  const allGraded = outcomes.map((o) => o.score.score).filter((s): s is number => s !== null);
  return {
    archetypes,
    total: outcomes.length,
    graded: allGraded.length,
    meanScore: mean(allGraded),
    totalViolations: outcomes.reduce((sum, o) => sum + o.score.violated, 0),
  };
}
