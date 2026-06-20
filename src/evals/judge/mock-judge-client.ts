// MockJudgeClient — the deterministic judge used in ALL CI runs (smoke + full). No network, no model.
// `descriptor.model === 'mock'` is the CI-safety invariant a test asserts: the live judge can never be
// instantiated in CI. Scores are a pure function of (request, sampleIndex), so aggregation math is
// fully reproducible. The real PinnedJudgeClient (increment 8) is a separate, env-gated class.

import type { JudgeClient, JudgeDescriptor, JudgeRequest, JudgeSample } from './judge-client';

export interface MockJudgeConfig {
  /** Per-sample scores, indexed by sampleIndex (cycled if shorter than N). */
  scores?: number[];
  /** Or a pure function of the request + sample index (takes precedence over `scores`). */
  scoreFor?: (request: JudgeRequest, sampleIndex: number) => number;
  descriptor?: Partial<JudgeDescriptor>;
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

export class MockJudgeClient implements JudgeClient {
  readonly descriptor: JudgeDescriptor;

  constructor(private readonly config: MockJudgeConfig = {}) {
    this.descriptor = {
      model: 'mock',
      version: '1',
      temperature: 0.4,
      samples: 5,
      ...config.descriptor,
    };
  }

  sample(request: JudgeRequest, sampleIndex: number): Promise<JudgeSample> {
    let raw: number;
    if (this.config.scoreFor) {
      raw = this.config.scoreFor(request, sampleIndex);
    } else if (this.config.scores && this.config.scores.length > 0) {
      raw = this.config.scores[sampleIndex % this.config.scores.length];
    } else {
      raw = 1;
    }
    return Promise.resolve({ score: clamp01(raw) });
  }
}
