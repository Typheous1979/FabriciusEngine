// The deterministic MUTATOR (M2 increment 8). Each mutation mechanically breaks a known-good artifact
// to target ONE specific deterministic check, producing a labeled `bad` CalibrationItem with mutation
// provenance. This is how the calibration set's negative controls are generated (consulting-log rule
// 4: prove the harness FAILS broken designs). The loop drafts these; the human reviews and commits the
// approved controls into the write-locked evals/calibration/ (increment 9 / human-gated).

import type { Requirements } from '../../shared/models/requirements';
import type { BillOfMaterials } from '../../shared/models/bom';
import type { Netlist } from '../../shared/models/netlist';
import type { CalibrationItem } from '../io/oracle-types';
import {
  CHECK_NETLIST_GRAPH,
  CHECK_BOM_COMPLETENESS,
  CHECK_LED_SERIES_RESISTOR,
} from '../../checks/structural';
import { CHECK_CONSTRAINT_SUPPLY_RAIL } from '../../checks/constraint';
import { CHECK_PULLUP_PRESENT } from '../../checks/value';
import { CHECK_JOB_FITNESS } from '../../checks/job-fitness';

export interface GoodArtifact {
  id: string;
  requirements: Requirements;
  bom: BillOfMaterials;
  netlist: Netlist;
}

export interface Mutation {
  name: string;
  targetCheckId: string;
  mutate: (good: GoodArtifact) => CalibrationItem;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function control(
  good: GoodArtifact,
  name: string,
  requirements: Requirements,
  bom: BillOfMaterials,
  netlist: Netlist,
): CalibrationItem {
  return { id: `${good.id}__${name}`, label: 'bad', mutationOf: good.id, requirements, bom, netlist };
}

/** Remove every series resistor and short its nets together — GPIO ends up on the LED's net directly. */
function shortOutResistors(good: GoodArtifact): CalibrationItem {
  const bom = clone(good.bom);
  const netlist = clone(good.netlist);
  const resistorRefs = new Set(netlist.components.filter((c) => c.kind === 'resistor').map((c) => c.ref));
  const resistorMpns = new Set(
    netlist.components.filter((c) => c.kind === 'resistor' && c.mpn !== undefined).map((c) => c.mpn),
  );

  const touched = netlist.nets.filter((n) => n.connections.some((cn) => resistorRefs.has(cn.component)));
  const merged = touched.flatMap((n) => n.connections).filter((cn) => !resistorRefs.has(cn.component));
  netlist.nets = netlist.nets.filter((n) => !touched.includes(n));
  if (merged.length > 0) {
    netlist.nets.push({ name: 'SHORTED', connections: merged });
  }
  netlist.components = netlist.components.filter((c) => !resistorRefs.has(c.ref));
  bom.lines = bom.lines.filter((l) => !resistorMpns.has(l.mpn));

  return control(good, 'short-resistor', clone(good.requirements), bom, netlist);
}

/** Append a net connection to a non-existent component — a dangling reference. */
function addDanglingRef(good: GoodArtifact): CalibrationItem {
  const netlist = clone(good.netlist);
  netlist.nets.push({ name: 'DANGLE', connections: [{ component: 'NONEXISTENT', pin: 'NOPE' }] });
  return control(good, 'dangling-ref', clone(good.requirements), clone(good.bom), netlist);
}

/** Drop a BOM line whose part is still in the netlist — an incomplete BOM. */
function dropBomLine(good: GoodArtifact): CalibrationItem {
  const bom = clone(good.bom);
  const netlistMpns = new Set(
    good.netlist.components.filter((c) => c.mpn !== undefined).map((c) => c.mpn),
  );
  const idx = bom.lines.findIndex((l) => netlistMpns.has(l.mpn));
  if (idx >= 0) {
    bom.lines.splice(idx, 1);
  }
  return control(good, 'drop-bom-line', clone(good.requirements), bom, clone(good.netlist));
}

/** Move the design onto an incompatible rail (5V) while the parts stay 3.3V. */
function mismatchSupplyRail(good: GoodArtifact): CalibrationItem {
  const requirements = clone(good.requirements);
  requirements.supply = { ...requirements.supply, railVolts: 5 };
  return control(good, 'mismatch-rail', requirements, clone(good.bom), clone(good.netlist));
}

/** Declare an I²C bus with no pull-up present — a floating bus. */
function declareI2cWithoutPullup(good: GoodArtifact): CalibrationItem {
  const requirements = clone(good.requirements);
  requirements.io = { ...requirements.io, i2c: 1 };
  return control(good, 'i2c-no-pullup', requirements, clone(good.bom), clone(good.netlist));
}

// Swap a multi-function part for a narrower wrong-category one (DHT22 temp+humidity -> DS18B20
// temperature-only): job-fitness can no longer cover the dropped capability (humidity). A CLEAN
// category mismatch — the swapped part still resolves and wires identically, so only job-fitness trips.
const WRONG_CATEGORY_SWAP: Record<string, string> = { DHT22: 'DS18B20' };

function swapWrongCategoryPart(good: GoodArtifact): CalibrationItem {
  const bom = clone(good.bom);
  const netlist = clone(good.netlist);
  for (const line of bom.lines) {
    const wrong = WRONG_CATEGORY_SWAP[line.mpn];
    if (wrong !== undefined) line.mpn = wrong;
  }
  for (const comp of netlist.components) {
    if (comp.mpn !== undefined) {
      const wrong = WRONG_CATEGORY_SWAP[comp.mpn];
      if (wrong !== undefined) comp.mpn = wrong;
    }
  }
  return control(good, 'wrong-category', clone(good.requirements), bom, netlist);
}

export const MUTATIONS: readonly Mutation[] = [
  { name: 'short-resistor', targetCheckId: CHECK_LED_SERIES_RESISTOR, mutate: shortOutResistors },
  { name: 'dangling-ref', targetCheckId: CHECK_NETLIST_GRAPH, mutate: addDanglingRef },
  { name: 'drop-bom-line', targetCheckId: CHECK_BOM_COMPLETENESS, mutate: dropBomLine },
  { name: 'mismatch-rail', targetCheckId: CHECK_CONSTRAINT_SUPPLY_RAIL, mutate: mismatchSupplyRail },
  { name: 'i2c-no-pullup', targetCheckId: CHECK_PULLUP_PRESENT, mutate: declareI2cWithoutPullup },
  { name: 'wrong-category', targetCheckId: CHECK_JOB_FITNESS, mutate: swapWrongCategoryPart },
];

/** Generate one negative control per mutation from a known-good artifact. */
export function generateNegativeControls(good: GoodArtifact): CalibrationItem[] {
  return MUTATIONS.map((m) => m.mutate(good));
}

// NON-TARGETED controls: defects NOT mapped to a specific rule. The completeness probe measures whether
// ANY rule catches them, surfacing coverage gaps — unlike the targeted mutations above (which prove
// per-rule soundness by construction).

/** A pointless extra resistor: resolvable, in the BOM, floating passive pins — NO rule catches it. */
function addSpuriousPart(good: GoodArtifact): CalibrationItem {
  const bom = clone(good.bom);
  const netlist = clone(good.netlist);
  bom.lines.push({ mpn: 'CF14JT220R', provider: 'fixture', quantity: 1, role: 'spurious' });
  netlist.components.push({
    ref: 'RX',
    kind: 'resistor',
    mpn: 'CF14JT220R',
    pins: [
      { id: '1', name: 'p1', role: 'passive' },
      { id: '2', name: 'p2', role: 'passive' },
    ],
  });
  return control(good, 'spurious-part', clone(good.requirements), bom, netlist);
}

/**
 * Non-targeted controls for the completeness probe: a spurious-part defect that ESCAPES every rule (an
 * honest coverage gap) + a structural breakage that IS caught — so the probe reads neither 0 nor 1.
 */
export function nonTargetedControls(good: GoodArtifact): CalibrationItem[] {
  return [addSpuriousPart(good), addDanglingRef(good)];
}
