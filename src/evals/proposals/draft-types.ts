// Draft shapes the loop stages into eval-proposals/ (redesign increment 7). Scenarios carry an
// applicable-rule list (expectRules); the one-time human-review surface is the RULE STATEMENTS file
// (plain-English, with OPTIONAL citations as audit metadata). There are NO cited rubrics — the judge
// is gone (ADR-0013). The human verifies the (few) rule citations once and promotes approved items
// into the write-locked evals/.

import type { Requirements } from '../../shared/models/requirements';
import type { BillOfMaterials } from '../../shared/models/bom';
import type { Netlist } from '../../shared/models/netlist';
import type { Citation } from './citation';

export interface ScenarioDraft {
  id: string;
  archetype: string;
  requirements: Requirements;
  smoke?: boolean;
  expectRules?: string[]; // the rule ids expected to apply to this scenario's recommended artifact
}

// A rule statement is the plain-English text the operator ratifies once. Citation is OPTIONAL audit
// metadata (present only for the few rules with a clean external grounding); `verified: false` always.
export interface RuleStatementDraft {
  id: string;
  statement: string;
  citation?: Citation;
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
  negativeControls: NegativeControlDraft[];
}
