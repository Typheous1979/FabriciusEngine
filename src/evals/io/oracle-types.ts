// On-disk shapes for the human-authored oracle DATA (read from the write-locked `evals/`). The loop
// never writes these into `evals/`; it may only draft them into `eval-proposals/` (increment 9), and
// the runner reads source-of-truth ONLY from `evals/`.

import type { Requirements } from '../../shared/models/requirements';
import type { BillOfMaterials } from '../../shared/models/bom';
import type { Netlist } from '../../shared/models/netlist';
import type { JudgeAssertion } from '../judge/judge-client';
import type { CalibrationLabel } from '../scoring/calibration-metrics';

export interface Scenario {
  id: string;
  archetype: string;
  requirements: Requirements;
  smoke?: boolean; // included in the per-push smoke subset; if no scenario is flagged, smoke runs all
}

export interface Rubric {
  scenarioId: string;
  assertions: JudgeAssertion[]; // each MUST carry a citationRef (enforced by the loader)
}

// A labeled design for judge calibration. `good` references are transcribed from a cited reference
// design; `bad` negative controls are produced by mechanically MUTATING a known-good artifact
// (increment 8's mutator). Unlike a Scenario, a calibration item carries its OWN frozen artifact —
// the harness scores the given {bom, netlist}, it does not re-run the recommender.
export interface CalibrationItem {
  id: string;
  label: CalibrationLabel; // ground truth: good should PASS, bad should FAIL
  requirements: Requirements;
  bom: BillOfMaterials;
  netlist: Netlist;
  rubric?: JudgeAssertion[]; // optional judge assertions (each cited)
  mutationOf?: string; // provenance: the good item this negative control was mutated from
}
