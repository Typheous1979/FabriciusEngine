// Draft shapes the loop stages into eval-proposals/. They are DELIBERATELY distinct from the runtime
// oracle types (io/oracle-types): a draft makes its Citation mandatory at the TYPE LEVEL — a rubric
// assertion draft cannot be constructed without one. The human verifies each citation and transcribes
// the approved item into the runtime shape inside the write-locked evals/.

import type { Requirements } from '../../shared/models/requirements';
import type { BillOfMaterials } from '../../shared/models/bom';
import type { Netlist } from '../../shared/models/netlist';
import type { Citation } from './citation';

export interface ScenarioDraft {
  id: string;
  archetype: string;
  requirements: Requirements;
  smoke?: boolean;
}

export interface RubricAssertionDraft {
  id: string;
  statement: string; // an appropriateness question (never a holistic "is it correct?")
  citation: Citation; // MANDATORY — no assertion draft without a citation
}

export interface RubricDraft {
  scenarioId: string;
  assertions: RubricAssertionDraft[];
}

export interface NegativeControlDraft {
  id: string;
  label: 'bad';
  mutationOf: string; // the good scenario this control was mutated from
  targetCheckId: string; // the check this control is built to trip
  requirements: Requirements;
  bom: BillOfMaterials;
  netlist: Netlist;
}

export interface ProposalBundle {
  archetype: string;
  scenarios: ScenarioDraft[];
  rubrics: RubricDraft[];
  negativeControls: NegativeControlDraft[];
}
