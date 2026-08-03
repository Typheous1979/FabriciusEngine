// Check framework types (M2). A check is a PURE rule over (requirements, bom, netlist, resolved
// parts) returning one of three statuses (ADR-0004 deterministic-first scoring):
//   - satisfied: the rule holds.
//   - violated:  the rule is contradicted by present data (a real, scored failure).
//   - unknown:   the data needed to decide is ABSENT (sparsity, ADR-0006). Surfaced, never silently
//                passed; excluded from the score denominator (scoring core, increment 4).
// Structural checks (increment 2) are always decidable -> they never return `unknown`. Data-dependent
// constraint checks (increment 3) return `unknown` exactly where the sparse catalog lacks the spec.

import type { Requirements } from '../shared/models/requirements';
import type { BillOfMaterials } from '../shared/models/bom';
import type { Netlist } from '../shared/models/netlist';
import type { Part } from '../shared/models/part';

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
  /**
   * Exact-IDENTITY resolution over the SAME snapshot (operator live review of PR #90): the unique
   * part a SPOKEN name exactly identifies after safe normalization — "Traco Power TSR 1-2433"
   * resolves the part whose mpn is "TSR 1-2433". Same shared matcher as the provider; never fuzzy.
   * Optional so directly-built contexts keep working; absent, callers fall back to `resolve`.
   */
  resolveExactName?(name: string): Part | undefined;
  /**
   * Power pins the recommender intentionally left UNCONNECTED by the fail-closed power-safety pass (#22).
   * A floating-power-pin finding on EXACTLY these (component, pin) is suppressed by netlist-graph — the
   * pin is unpowered by design, pending a compatible rail. Any OTHER floating power/GND pin still fails
   * (binding condition 6). Absent/empty => the pre-#22 behavior (every floating power pin is a violation).
   */
  withheldPowerPins?: ReadonlyArray<{ component: string; pin: string }>;
}

export type Check = (ctx: CheckContext) => CheckResult;
