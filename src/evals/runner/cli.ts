// CLI entrypoint for the eval harness (M2 increment 6). Wired to the `eval:*` npm scripts via
// vite-node (no new dependency). It instantiates ONLY the deterministic stack — TrivialRecommender +
// FixtureComponentSearchProvider + MockJudgeClient — so no live model and no network ever enter a CI
// run. The real env-gated PinnedJudgeClient (increment 8) is deliberately NOT wired here.

import process from 'node:process';
import { runEval, type EvalMode } from './run-eval';
import { buildReport } from '../io/report';
import { TrivialRecommender } from '../../modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../../modules/search/fixture-provider';
import { MockJudgeClient } from '../judge/mock-judge-client';

function parseMode(argv: readonly string[]): EvalMode {
  for (const token of argv) {
    const value = token.startsWith('--mode=') ? token.slice('--mode='.length) : token;
    if (value === 'smoke' || value === 'full' || value === 'calibrate') {
      return value;
    }
  }
  return 'smoke';
}

async function main(): Promise<void> {
  const mode = parseMode(process.argv.slice(2));
  const report = await runEval({
    root: process.cwd(),
    mode,
    recommender: new TrivialRecommender(),
    provider: new FixtureComponentSearchProvider(),
    judge: new MockJudgeClient(),
  });

  const { json, table } = buildReport(report);
  process.stdout.write(`${table}\n`);
  if (process.env.EVAL_JSON === '1') {
    process.stdout.write(`${json}\n`);
  }
  if (mode === 'calibrate') {
    process.stdout.write(
      'note: calibration metrics (precision/recall over evals/calibration/) land in increment 7; ' +
        'the pinned real judge is increment 8 (env-gated, never in CI).\n',
    );
  }
  // exitCode (not exit()) so stdout flushes before the process ends.
  process.exitCode = report.exitCode;
}

void main();
