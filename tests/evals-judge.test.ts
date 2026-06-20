import { describe, it, expect } from 'vitest';
import {
  MockJudgeClient,
  aggregateAssertion,
  aggregateScenario,
} from '../src/evals/judge';
import type { JudgeRequest } from '../src/evals/judge';

// M2 increment 5: the JudgeClient + MockJudgeClient (the CI judge) + N=5 mean/variance aggregation
// (ADR-0007: temp ≈ 0.4, N = 5, aggregate by mean, report variance — the variance is ε for M3
// stall-detection, ADR-0009). The machinery is validated entirely with the deterministic mock; NO
// live judge exists in CI. The `descriptor.model === 'mock'` assertion is the CI-safety proof.

const req = (id: string): JudgeRequest => ({
  assertion: { id, statement: `is ${id} appropriate?`, citationRef: `cite:${id}` },
  artifactSummary: 'U1 ESP32; D1 LED via R1 220Ω; DHT22 on GPIO',
});

describe('MockJudgeClient — the deterministic CI judge', () => {
  it('reports a mock descriptor with the ADR-0007 config (temp 0.4, N=5)', () => {
    const judge = new MockJudgeClient();
    expect(judge.descriptor.model).toBe('mock'); // proves no live model in CI
    expect(judge.descriptor.temperature).toBeCloseTo(0.4, 10);
    expect(judge.descriptor.samples).toBe(5);
  });

  it('is a pure function of (request, sampleIndex): same inputs -> same sample', async () => {
    const judge = new MockJudgeClient({ scores: [0.6, 0.8, 0.7, 0.9, 0.5] });
    const a = await judge.sample(req('x'), 2);
    const b = await judge.sample(req('x'), 2);
    expect(a.score).toBe(0.7);
    expect(b.score).toBe(0.7);
  });

  it('clamps out-of-range scores into [0,1]', async () => {
    const judge = new MockJudgeClient({ scoreFor: () => 1.5 });
    expect((await judge.sample(req('x'), 0)).score).toBe(1);
  });
});

describe('aggregateAssertion — N=5 mean + variance', () => {
  it('draws exactly N samples and reports their mean and (sample) variance', async () => {
    const judge = new MockJudgeClient({ scores: [0.6, 0.8, 0.7, 0.9, 0.5] });
    const agg = await aggregateAssertion(judge, req('temp-sensor-appropriate'));

    expect(agg.n).toBe(5);
    expect(agg.scores).toEqual([0.6, 0.8, 0.7, 0.9, 0.5]);
    expect(agg.mean).toBeCloseTo(0.7, 10);
    // sample variance = Σ(x-0.7)^2 / (5-1) = 0.10 / 4 = 0.025
    expect(agg.variance).toBeCloseTo(0.025, 10);
    expect(agg.stddev).toBeCloseTo(Math.sqrt(0.025), 10);
  });

  it('reports zero variance when every sample agrees', async () => {
    const judge = new MockJudgeClient({ scoreFor: () => 0.8 });
    const agg = await aggregateAssertion(judge, req('x'));
    expect(agg.mean).toBeCloseTo(0.8, 10);
    expect(agg.variance).toBe(0);
  });
});

describe('aggregateScenario — combine assertions into one judge mean', () => {
  it('averages the per-assertion means into the scenario judge mean', async () => {
    // assertion A mean = 0.6; assertion B mean = 0.8 -> scenario mean = 0.7
    const judge = new MockJudgeClient({
      scoreFor: (r) => (r.assertion.id === 'A' ? 0.6 : 0.8),
    });
    const result = await aggregateScenario(judge, [req('A'), req('B')]);

    expect(result.assertions).toHaveLength(2);
    expect(result.assertions[0].mean).toBeCloseTo(0.6, 10);
    expect(result.assertions[1].mean).toBeCloseTo(0.8, 10);
    expect(result.mean).toBeCloseTo(0.7, 10);
  });

  it('a rubric with no assertions yields a null judge mean (nothing to judge)', async () => {
    const judge = new MockJudgeClient();
    const result = await aggregateScenario(judge, []);
    expect(result.assertions).toEqual([]);
    expect(result.mean).toBeNull();
  });
});
