// On-disk shapes for the human-authored oracle DATA (read from the write-locked `evals/`). The loop
// never writes these into `evals/`; it may only draft them into `eval-proposals/` (increment 9), and
// the runner reads source-of-truth ONLY from `evals/`.

import type { Requirements } from '../../shared/models/requirements';
import type { BillOfMaterials } from '../../shared/models/bom';
import type { Netlist } from '../../shared/models/netlist';
import type { CalibrationLabel } from '../scoring/calibration-metrics';

export interface Scenario {
  id: string;
  archetype: string;
  requirements: Requirements;
  smoke?: boolean; // included in the per-push smoke subset; if no scenario is flagged, smoke runs all
  expectRules?: string[]; // optional: the exact rule ids expected to apply (drift check in the runner)
}

// A labeled design for rule-integrity calibration. `good` positives + `bad` negative controls (the
// latter produced by mechanically MUTATING a known-good artifact). Unlike a Scenario, a calibration
// item carries its OWN frozen artifact — the harness scores the given {bom, netlist} with the
// deterministic rules (no judge — ADR-0013), it does not re-run the recommender.
export interface CalibrationItem {
  id: string;
  label: CalibrationLabel; // ground truth: good should PASS, bad should FAIL
  requirements: Requirements;
  bom: BillOfMaterials;
  netlist: Netlist;
  mutationOf?: string; // provenance: the good item this negative control was mutated from
}
