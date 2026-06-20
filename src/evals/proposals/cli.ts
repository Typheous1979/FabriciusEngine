// CLI to (re)generate the loop's proposal drafts into eval-proposals/. Run with:
//   npx vite-node src/evals/proposals/cli.ts
// Deterministic + offline (Trivial recommender + fixture provider). The output is a set of DRAFTS for
// human citation-verification — never authoritative, never read by the runner until promoted to evals/.

import process from 'node:process';
import { TrivialRecommender } from '../../modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../../modules/search/fixture-provider';
import { buildProposalBundles } from './drafts';
import { writeProposalBundles } from './writer';

async function main(): Promise<void> {
  const bundles = await buildProposalBundles(new TrivialRecommender(), new FixtureComponentSearchProvider());
  const result = writeProposalBundles(process.cwd(), bundles);
  const scenarios = bundles.reduce((n, b) => n + b.scenarios.length, 0);
  const assertions = bundles.reduce((n, b) => n + b.rubrics.reduce((m, r) => m + r.assertions.length, 0), 0);
  const controls = bundles.reduce((n, b) => n + b.negativeControls.length, 0);
  process.stdout.write(
    `wrote ${result.files.length} files under ${result.dir}\n` +
      `  ${bundles.length} archetypes, ${scenarios} scenarios, ${assertions} cited assertions, ${controls} negative controls\n` +
      `  these are DRAFTS — a human must verify each citation and promote approved items into evals/\n`,
  );
}

void main();
