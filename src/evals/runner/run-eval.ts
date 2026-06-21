// The eval runner. Pure of process/stdout (the CLI shell handles those): given a repo root + injected
// recommender/provider, it loads the oracle from `evals/` ONLY, runs the recommender on each frozen
// scenario, scores the artifacts with the DETERMINISTIC rules (no judge — ADR-0013), and gates against
// the loaded thresholds. With no oracle data it degrades to `empty-oracle` and exit 0 — the "gate
// wired, not green" bootstrap that keeps CI green before any human authoring.

import type { Recommender } from '../../modules/recommend/recommender';
import type { ComponentSearchProvider } from '../../modules/search/component-search-provider';
import type { BillOfMaterials } from '../../shared/models/bom';
import type { Netlist } from '../../shared/models/netlist';
import type { Part } from '../../shared/models/part';
import { makeCheckContext } from '../../checks/context';
import { CHECK_REGISTRY } from '../../checks/registry';
import { runRules, applicableRuleIds, NOT_EVALUATED_RULE_IDS } from '../../checks/rule';
import type { CheckResult } from '../../checks/types';
import { scoreScenario, type ScenarioScore } from '../scoring/scenario-score';
import { scoreSuite, type ScenarioOutcome, type SuiteScore } from '../scoring/suite-score';
import { gate, type GateResult } from '../scoring/thresholds';
import { oracleDir, loadScenarios, loadThresholds } from '../io/loaders';

export type EvalMode = 'smoke' | 'full' | 'calibrate';

export interface RunEvalOptions {
  root: string; // repo root; the oracle is <root>/evals
  mode: EvalMode;
  recommender: Recommender;
  provider: ComponentSearchProvider;
}

export interface EvalReport {
  mode: EvalMode;
  status: 'ok' | 'empty-oracle' | 'error';
  scenarioCount: number;
  outcomes: ScenarioOutcome[];
  suite: SuiteScore | null;
  gate: GateResult | null;
  selfConsistent: boolean;
  notEvaluated: readonly string[]; // rules deliberately not scored in v1 (perpetual unknown)
  errors: string[];
  exitCode: number;
  banner: string;
}

async function resolveParts(
  provider: ComponentSearchProvider,
  bom: BillOfMaterials,
  netlist: Netlist,
): Promise<Map<string, Part>> {
  const mpns = new Set<string>();
  bom.lines.forEach((l) => mpns.add(l.mpn));
  netlist.components.forEach((c) => {
    if (c.mpn !== undefined) mpns.add(c.mpn);
  });
  const map = new Map<string, Part>();
  for (const mpn of mpns) {
    const part = await provider.getByMpn(mpn);
    if (part) map.set(mpn, part);
  }
  return map;
}

export async function runEval(opts: RunEvalOptions): Promise<EvalReport> {
  const { root, mode, recommender, provider } = opts;
  const oracle = oracleDir(root);

  const all = loadScenarios(oracle);
  // The per-push smoke subset: scenarios flagged smoke; if none are flagged, smoke runs all.
  const scenarios =
    mode === 'smoke' && all.some((s) => s.smoke === true) ? all.filter((s) => s.smoke === true) : all;

  if (scenarios.length === 0) {
    return {
      mode,
      status: 'empty-oracle',
      scenarioCount: 0,
      outcomes: [],
      suite: null,
      gate: null,
      selfConsistent: true,
      notEvaluated: NOT_EVALUATED_RULE_IDS,
      errors: [],
      exitCode: 0,
      banner: `EMPTY ORACLE — no scenarios in ${oracle}. Gate wired, not green (awaiting human authoring).`,
    };
  }

  const outcomes: ScenarioOutcome[] = [];
  const errors: string[] = [];
  let selfConsistent = true;

  for (const scenario of scenarios) {
    const { bom, netlist } = await recommender.recommend(scenario.requirements, provider);
    const parts = await resolveParts(provider, bom, netlist);
    const ctx = makeCheckContext({ requirements: scenario.requirements, bom, netlist, parts });
    const results: CheckResult[] = runRules(ctx);

    for (const r of results) {
      if (!CHECK_REGISTRY.has(r.id)) {
        selfConsistent = false;
        errors.push(`scenario ${scenario.id}: unregistered check id ${r.id}`);
      }
    }

    // Optional: a scenario may pin the exact set of rules it expects to apply (catches drift).
    if (scenario.expectRules !== undefined) {
      const actual = applicableRuleIds(ctx);
      const missing = scenario.expectRules.filter((id) => !actual.includes(id));
      const extra = actual.filter((id) => !scenario.expectRules!.includes(id));
      if (missing.length > 0 || extra.length > 0) {
        selfConsistent = false;
        errors.push(
          `scenario ${scenario.id}: applicable rules [${actual.join(', ')}] != expectRules [${scenario.expectRules.join(', ')}]`,
        );
      }
    }

    const score: ScenarioScore = scoreScenario(results);
    outcomes.push({ scenarioId: scenario.id, archetype: scenario.archetype, score });
  }

  const suite = scoreSuite(outcomes);
  const gateResult = gate(suite, outcomes, loadThresholds(oracle));

  const status: EvalReport['status'] = selfConsistent ? 'ok' : 'error';
  const exitCode = !selfConsistent || gateResult.passed === false ? 1 : 0;
  const banner =
    `mode=${mode} scenarios=${scenarios.length} ` +
    `suiteMean=${suite.meanScore === null ? 'n/a' : suite.meanScore.toFixed(3)} ` +
    `gate=${gateResult.passed === null ? 'ungated' : gateResult.passed ? 'pass' : 'FAIL'}`;

  return {
    mode,
    status,
    scenarioCount: scenarios.length,
    outcomes,
    suite,
    gate: gateResult,
    selfConsistent,
    notEvaluated: NOT_EVALUATED_RULE_IDS,
    errors,
    exitCode,
    banner,
  };
}
