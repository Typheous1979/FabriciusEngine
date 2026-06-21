// CLI entrypoint for the eval harness. Wired to the `eval:*` npm scripts via vite-node (no new
// dependency). It instantiates ONLY the deterministic stack — TrivialRecommender +
// FixtureComponentSearchProvider — and scores with deterministic rules (no judge — ADR-0013), so no
// live model and no network ever enter a run.

import process from 'node:process';
import { runEval, type EvalMode } from './run-eval';
import { buildReport } from '../io/report';
import { TrivialRecommender } from '../../modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../../modules/search/fixture-provider';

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
  });

  const { json, table } = buildReport(report);
  process.stdout.write(`${table}\n`);
  if (process.env.EVAL_JSON === '1') {
    process.stdout.write(`${json}\n`);
  }
  if (mode === 'calibrate') {
    process.stdout.write(
      'note: calibrate scores known-good positives + negative controls over evals/calibration/ with the ' +
        'deterministic rules (NCFR); there is no judge in v1 (ADR-0013).\n',
    );
  }
  // exitCode (not exit()) so stdout flushes before the process ends.
  process.exitCode = report.exitCode;
}

void main();
