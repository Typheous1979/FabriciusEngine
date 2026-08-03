// Build a pure CheckContext from a pre-resolved parts snapshot. Resolution (which hits the async
// provider) happens OUTSIDE the checks so the checks themselves stay pure and synchronous; the
// caller awaits the provider once, builds the mpn -> Part map, and passes it here. The io/ layer
// (increment 6) will assemble this from the provider; for now tests/callers build the map directly.

import type { Requirements } from '../shared/models/requirements';
import type { BillOfMaterials } from '../shared/models/bom';
import type { Netlist } from '../shared/models/netlist';
import type { Part } from '../shared/models/part';
import type { CheckContext } from './types';
import { resolveExactPart } from '../shared/models/exact-part-identity';

export interface CheckContextInput {
  requirements: Requirements;
  bom: BillOfMaterials;
  netlist: Netlist;
  parts: ReadonlyMap<string, Part>;
  /** Pins the fail-closed power-safety pass left unconnected (#22) — forwarded to netlist-graph for
   *  the floating-pin reconciliation (binding condition 6). Optional; defaults to none. */
  withheldPowerPins?: ReadonlyArray<{ component: string; pin: string }>;
}

export function makeCheckContext(input: CheckContextInput): CheckContext {
  const { requirements, bom, netlist, parts, withheldPowerPins } = input;
  const snapshot = [...parts.values()];
  return {
    requirements,
    bom,
    netlist,
    resolve: (mpn: string): Part | undefined => parts.get(mpn),
    // The shared exact-identity matcher over the same snapshot — a converter claim spoken as
    // "Traco Power TSR 1-2433" resolves the placed "TSR 1-2433" (checks and recommender agree).
    resolveExactName: (name: string): Part | undefined => resolveExactPart(name, snapshot),
    withheldPowerPins,
  };
}
