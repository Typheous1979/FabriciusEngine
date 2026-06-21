import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import * as evals from '../src/evals';

// CI-safety invariant (ADR-0013): the v1 oracle is deterministic-only — there is NO judge anywhere.
// This replaces the old `judgeModel === 'mock'` assertion. Three prongs: the judge module is deleted,
// the public surface exposes no judge, and the v1 scoring/runner path imports no judge.

// The deterministic v1 path. None of these may import judge code or thread a judge mean.
const V1_PATH = [
  'src/evals/scoring/scenario-score.ts',
  'src/evals/runner/run-eval.ts',
  'src/evals/runner/run-calibration.ts',
  'src/evals/runner/cli.ts',
  'src/evals/io/loaders.ts',
  'src/evals/io/oracle-types.ts',
  'src/evals/io/report.ts',
];

describe('v1 oracle is deterministic-only — no judge anywhere', () => {
  it('the judge module is deleted', () => {
    expect(existsSync('src/evals/judge')).toBe(false);
  });

  it('the evals public surface exposes no judge symbol', () => {
    const surface = evals as Record<string, unknown>;
    expect(surface.MockJudgeClient).toBeUndefined();
    expect(surface.PinnedJudgeClient).toBeUndefined();
    expect(surface.aggregateScenario).toBeUndefined();
    expect(surface.aggregateAssertion).toBeUndefined();
  });

  it('no v1 file imports judge code or threads a judge mean', () => {
    for (const file of V1_PATH) {
      const src = readFileSync(file, 'utf8');
      expect(src, `${file} imports a judge module`).not.toMatch(/from ['"][^'"]*judge[^'"]*['"]/);
      expect(src, `${file} still references judgeMean`).not.toMatch(/judgeMean/);
    }
  });
});
