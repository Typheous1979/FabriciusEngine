// Check framework types (M2). A check is a PURE rule over (requirements, bom, netlist, resolved
// parts) returning one of three statuses (ADR-0004 deterministic-first scoring):
//   - satisfied: the rule holds.
//   - violated:  the rule is contradicted by present data (a real, scored failure).
//   - unknown:   the data needed to decide is ABSENT (sparsity, ADR-0006). Surfaced, never silently
//                passed; excluded from the score denominator (scoring core, increment 4).
// Structural checks (increment 2) are always decidable -> they never return `unknown`. Data-dependent
// constraint checks (increment 3) return `unknown` exactly where the sparse catalog lacks the spec.

import type { Requirements } from '../../shared/models/requirements';
import type { BillOfMaterials } from '../../shared/models/bom';
import type { Netlist } from '../../shared/models/netlist';
import type { Part } from '../../shared/models/part';

export type CheckStatus = 'satisfied' | 'violated' | 'unknown';

export interface CheckResult {
  id: string;
  status: CheckStatus;
  detail: string; // human-readable explanation of the verdict
  citationRef?: string; // grounding reference; populated for human-authored judge rubric assertions
}

export interface CheckContext {
  requirements: Requirements;
  bom: BillOfMaterials;
  netlist: Netlist;
  /** Pure, pre-resolved catalog snapshot: mpn -> Part, or undefined if it did not resolve. No IO. */
  resolve(mpn: string): Part | undefined;
}

export type Check = (ctx: CheckContext) => CheckResult;
