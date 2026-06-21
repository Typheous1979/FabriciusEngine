// CLI to (re)generate the loop's proposal drafts into eval-proposals/. Run with:
//   npx vite-node src/evals/proposals/cli.ts
// Deterministic + offline (Trivial recommender + fixture provider). Output = rule statements + scenarios
// (with expectRules) + negative controls — DRAFTS for the operator to ratify/verify, never authoritative
// and never read by the runner until promoted to evals/ (no judge in v1 — ADR-0013).

import process from 'node:process';
import { TrivialRecommender } from '../../modules/recommend/trivial-recommender';
import { FixtureComponentSearchProvider } from '../../modules/search/fixture-provider';
import { buildProposalBundles, buildRuleStatements } from './drafts';
import { writeProposals } from './writer';

async function main(): Promise<void> {
  const rules = buildRuleStatements();
  const bundles = await buildProposalBundles(new TrivialRecommender(), new FixtureComponentSearchProvider());
  const result = writeProposals(process.cwd(), rules, bundles);
  const scenarios = bundles.reduce((n, b) => n + b.scenarios.length, 0);
  const controls = bundles.reduce((n, b) => n + b.negativeControls.length, 0);
  process.stdout.write(
    `wrote ${result.files.length} files under ${result.dir}\n` +
      `  ${rules.length} rule statements, ${bundles.length} archetypes, ${scenarios} scenarios, ${controls} negative controls\n` +
      `  DRAFTS — the operator ratifies the rule statements (one-time, plain-English) and promotes approved items into evals/\n`,
  );
}

void main();
