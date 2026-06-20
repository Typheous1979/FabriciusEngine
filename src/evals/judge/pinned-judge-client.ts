// PinnedJudgeClient — the REAL-model judge SKELETON (M2 increment 8). It is ENV-GATED: the constructor
// throws unless FABRICIUS_ENABLE_PINNED_JUDGE=1, so CI/smoke/full (which never set it) can never
// instantiate it — a stray wire-up fails loud rather than silently calling a live model. The actual
// model transport is INJECTED (`complete`); this repo ships no provider, no credentials, no network.
// The human pins model+version at calibration, FROM A DIFFERENT MODEL FAMILY THAN THE MAKER (extra
// anti-circularity margin beyond ADR-0004), and runs it only in a human/nightly session.

import process from 'node:process';
import type { JudgeClient, JudgeDescriptor, JudgeRequest, JudgeSample } from './judge-client';

export const JUDGE_ENABLE_ENV = 'FABRICIUS_ENABLE_PINNED_JUDGE';

export interface PinnedJudgeConfig {
  model: string;
  version: string;
  temperature?: number; // ADR-0007 default 0.4
  samples?: number; // ADR-0007 default N=5
  /** The injected model transport: returns the raw model response for one judging prompt. */
  complete: (prompt: string) => Promise<string>;
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

/** Extract a [0,1] score from a model response ("SCORE: 0.8", "0.8", ...). Throws if none found. */
export function parseJudgeScore(raw: string): number {
  const match = /(-?\d+(?:\.\d+)?)/.exec(raw);
  if (!match) {
    throw new Error(`PinnedJudgeClient: no parseable score in response: ${JSON.stringify(raw)}`);
  }
  return clamp01(Number(match[1]));
}

export class PinnedJudgeClient implements JudgeClient {
  readonly descriptor: JudgeDescriptor;

  constructor(private readonly config: PinnedJudgeConfig) {
    if (process.env[JUDGE_ENABLE_ENV] !== '1') {
      throw new Error(
        `PinnedJudgeClient is env-gated and must NEVER run in CI. Set ${JUDGE_ENABLE_ENV}=1 to enable ` +
          'the live judge in a human/nightly calibration session only.',
      );
    }
    this.descriptor = {
      model: config.model,
      version: config.version,
      temperature: config.temperature ?? 0.4,
      samples: config.samples ?? 5,
    };
  }

  async sample(request: JudgeRequest, sampleIndex: number): Promise<JudgeSample> {
    const prompt = buildJudgePrompt(request, sampleIndex);
    const raw = await this.config.complete(prompt);
    return { score: parseJudgeScore(raw), rationale: raw };
  }
}

function buildJudgePrompt(request: JudgeRequest, sampleIndex: number): string {
  const { assertion, artifactSummary } = request;
  return [
    `You are grading ONE appropriateness assertion about a hobby-electronics design suggestion.`,
    `Assertion: ${assertion.statement}`,
    `Grounding citation: ${assertion.citationRef}`,
    `Design under review: ${artifactSummary}`,
    `Answer with a single score in [0,1] for how well the assertion holds (1 = fully appropriate).`,
    `(sample ${sampleIndex})`,
  ].join('\n');
}
