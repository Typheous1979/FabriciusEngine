// Judge aggregation (ADR-0007): draw N samples per assertion, aggregate by MEAN, and report VARIANCE
// (the per-assertion sample variance characterizes judge noise; its magnitude is the ε used for M3
// stall-detection, ADR-0009). A scenario's rubric may hold several assertions; the scenario judge mean
// is the mean of the per-assertion means, and feeds scoreScenario() as the quality term.

import type { JudgeClient, JudgeRequest } from './judge-client';

export interface JudgeAggregate {
  assertionId: string;
  n: number;
  scores: number[];
  mean: number;
  variance: number; // unbiased sample variance (÷ n-1); 0 when n < 2
  stddev: number;
}

export interface ScenarioJudgeResult {
  assertions: JudgeAggregate[];
  mean: number | null; // mean of per-assertion means; null when there are no assertions
  meanVariance: number | null; // mean of per-assertion variances (a scenario-level noise summary)
}

function meanOf(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** N-sample mean + unbiased sample variance for one rubric assertion. */
export async function aggregateAssertion(
  client: JudgeClient,
  request: JudgeRequest,
): Promise<JudgeAggregate> {
  const n = client.descriptor.samples;
  const scores: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const sample = await client.sample(request, i);
    scores.push(sample.score);
  }
  const mean = meanOf(scores);
  const variance =
    n > 1 ? scores.reduce((acc, x) => acc + (x - mean) ** 2, 0) / (n - 1) : 0;
  return { assertionId: request.assertion.id, n, scores, mean, variance, stddev: Math.sqrt(variance) };
}

/** Aggregate every assertion in a scenario's rubric; combine into one scenario judge mean. */
export async function aggregateScenario(
  client: JudgeClient,
  requests: readonly JudgeRequest[],
): Promise<ScenarioJudgeResult> {
  const assertions: JudgeAggregate[] = [];
  for (const request of requests) {
    assertions.push(await aggregateAssertion(client, request));
  }
  if (assertions.length === 0) {
    return { assertions, mean: null, meanVariance: null };
  }
  return {
    assertions,
    mean: meanOf(assertions.map((a) => a.mean)),
    meanVariance: meanOf(assertions.map((a) => a.variance)),
  };
}
