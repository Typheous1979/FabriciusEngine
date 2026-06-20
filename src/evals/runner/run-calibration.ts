// Calibration orchestration (M2 increment 7). For each labeled CalibrationItem it scores the GIVEN
// frozen artifact (checks + judge, exactly like the runner — but the artifact is fixed, not
// recommended), turns the score into a pass/fail prediction at a decision threshold, and feeds the
// labeled predictions to the pure computeMetrics(). The deterministic hard-cap means a structurally
// broken negative control scores 0 and is FAILED regardless of any judge mean. In CI the judge is the
// MockJudgeClient; the human runs this with the pinned judge (increment 8) to set thresholds + ε.

import type { ComponentSearchProvider } from '../../modules/search/component-search-provider';
import type { Part } from '../../shared/models/part';
import type { BillOfMaterials } from '../../shared/models/bom';
import type { Netlist } from '../../shared/models/netlist';
import { makeCheckContext } from '../checks/context';
import { ALL_CHECKS, runChecks } from '../checks/registry';
import { scoreScenario } from '../scoring/scenario-score';
import {
  computeMetrics,
  type CalibrationMetrics,
  type LabeledPrediction,
  type Prediction,
} from '../scoring/calibration-metrics';
import type { JudgeClient, JudgeRequest } from '../judge/judge-client';
import { aggregateScenario } from '../judge/judge-aggregate';
import type { CalibrationItem } from '../io/oracle-types';

export interface CalibrationItemOutcome {
  id: string;
  label: CalibrationItem['label'];
  score: number | null;
  predicted: Prediction;
  correct: boolean;
}

export interface CalibrationRun {
  threshold: number;
  outcomes: CalibrationItemOutcome[];
  metrics: CalibrationMetrics;
}

export interface RunCalibrationOptions {
  judge: JudgeClient;
  provider: ComponentSearchProvider;
  items: readonly CalibrationItem[];
  threshold: number; // a score >= threshold predicts pass (accept as good)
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

export async function runCalibration(opts: RunCalibrationOptions): Promise<CalibrationRun> {
  const { judge, provider, items, threshold } = opts;
  const outcomes: CalibrationItemOutcome[] = [];

  for (const item of items) {
    const parts = await resolveParts(provider, item.bom, item.netlist);
    const ctx = makeCheckContext({ requirements: item.requirements, bom: item.bom, netlist: item.netlist, parts });
    const results = runChecks(ALL_CHECKS, ctx);

    const requests: JudgeRequest[] = (item.rubric ?? []).map((assertion) => ({
      assertion,
      artifactSummary: `${item.bom.lines.length} BOM lines, ${item.netlist.components.length} components`,
    }));
    const judged = await aggregateScenario(judge, requests);
    const { score } = scoreScenario(results, judged.mean);

    const predicted: Prediction = score !== null && score >= threshold ? 'pass' : 'fail';
    const correct = (predicted === 'pass') === (item.label === 'good');
    outcomes.push({ id: item.id, label: item.label, score, predicted, correct });
  }

  const predictions: LabeledPrediction[] = outcomes.map((o) => ({
    id: o.id,
    label: o.label,
    predicted: o.predicted,
  }));
  return { threshold, outcomes, metrics: computeMetrics(predictions) };
}
