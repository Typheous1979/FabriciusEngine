// Build a pure CheckContext from a pre-resolved parts snapshot. Resolution (which hits the async
// provider) happens OUTSIDE the checks so the checks themselves stay pure and synchronous; the
// caller awaits the provider once, builds the mpn -> Part map, and passes it here. The io/ layer
// (increment 6) will assemble this from the provider; for now tests/callers build the map directly.

import type { Requirements } from '../../shared/models/requirements';
import type { BillOfMaterials } from '../../shared/models/bom';
import type { Netlist } from '../../shared/models/netlist';
import type { Part } from '../../shared/models/part';
import type { CheckContext } from './types';

export interface CheckContextInput {
  requirements: Requirements;
  bom: BillOfMaterials;
  netlist: Netlist;
  parts: ReadonlyMap<string, Part>;
}

export function makeCheckContext(input: CheckContextInput): CheckContext {
  const { requirements, bom, netlist, parts } = input;
  return {
    requirements,
    bom,
    netlist,
    resolve: (mpn: string): Part | undefined => parts.get(mpn),
  };
}
