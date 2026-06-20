import { describe, it, expect } from 'vitest';
import { PinnedJudgeClient, JUDGE_ENABLE_ENV } from '../src/evals/judge';
import type { JudgeRequest } from '../src/evals/judge';

// M2 increment 8: the PinnedJudgeClient SKELETON — the real-model judge, ENV-GATED so CI/smoke/full
// can never instantiate it. The test exercises the skeleton with an INJECTED fake transport (never a
// real model, never the network) and sets the gate env only transiently. The load-bearing safety
// property: without the enable env, construction THROWS — so a stray wire-up in CI fails loud.

const req: JudgeRequest = {
  assertion: { id: 'a', statement: 'is X appropriate?', citationRef: 'cite:x' },
  artifactSummary: 'U1 ESP32, 1 component',
};

describe('PinnedJudgeClient — env-gated out of CI', () => {
  it('throws when constructed without the enable env (the CI-safety guard)', () => {
    delete process.env[JUDGE_ENABLE_ENV];
    expect(
      () => new PinnedJudgeClient({ model: 'claude-judge', version: '2026-01', complete: () => Promise.resolve('0.8') }),
    ).toThrow(/env-gated/i);
  });

  it('with the env enabled + an injected transport, reports a non-mock pinned descriptor (ADR-0007)', async () => {
    process.env[JUDGE_ENABLE_ENV] = '1';
    try {
      const judge = new PinnedJudgeClient({
        model: 'claude-judge',
        version: '2026-01',
        complete: () => Promise.resolve('SCORE: 0.8'),
      });
      expect(judge.descriptor.model).toBe('claude-judge');
      expect(judge.descriptor.model).not.toBe('mock'); // distinct from the CI judge
      expect(judge.descriptor.temperature).toBeCloseTo(0.4, 10);
      expect(judge.descriptor.samples).toBe(5);

      const sample = await judge.sample(req, 0);
      expect(sample.score).toBeCloseTo(0.8, 10);
    } finally {
      delete process.env[JUDGE_ENABLE_ENV];
    }
  });

  it('parses a bare-number transport response and clamps to [0,1]', async () => {
    process.env[JUDGE_ENABLE_ENV] = '1';
    try {
      const judge = new PinnedJudgeClient({ model: 'm', version: 'v', complete: () => Promise.resolve('1.4') });
      expect((await judge.sample(req, 0)).score).toBe(1); // clamped
    } finally {
      delete process.env[JUDGE_ENABLE_ENV];
    }
  });

  it('throws on an unparseable transport response (a judge must return a score)', async () => {
    process.env[JUDGE_ENABLE_ENV] = '1';
    try {
      const judge = new PinnedJudgeClient({ model: 'm', version: 'v', complete: () => Promise.resolve('no number here') });
      await expect(judge.sample(req, 0)).rejects.toThrow();
    } finally {
      delete process.env[JUDGE_ENABLE_ENV];
    }
  });
});
