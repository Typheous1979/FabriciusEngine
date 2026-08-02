// Validation seam (ADR-0014). Runs the shared deterministic verification layer (src/checks/) over an
// emitted artifact and maps each CheckResult to a tier-labeled ValidationClaim. The import is DOWNWARD
// (modules/recommend -> src/checks; checks depend only on shared/models, never on modules/), so this
// reuses the exact same rule checks the eval harness scores with — no rule is reimplemented, and no
// product->harness inversion is introduced. v1 emits a single tier: 'structural'. A claim is
// structural-only and never asserts electrical correctness (ADR-0013 §10; SPEC §4).

import type { Requirements } from '../../shared/models/requirements';
import type { BillOfMaterials } from '../../shared/models/bom';
import type { Netlist } from '../../shared/models/netlist';
import type { Part } from '../../shared/models/part';
import type { ComponentSearchProvider } from '../search/component-search-provider';
import { makeCheckContext } from '../../checks/context';
import { runRules } from '../../checks/rule';
import type { CheckResult } from '../../checks/types';
import type { ValidationClaim } from './recommender';

/** Pure mapping: a raw structural CheckResult -> a tier-labeled validation claim. */
export function toClaim(result: CheckResult): ValidationClaim {
  return {
    verifierId: result.id,
    tier: 'structural',
    status: result.status,
    scope: result.detail,
  };
}

/** Resolve the parts referenced by the artifact (mpn -> Part) via the provider. */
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

/**
 * Run the shared structural checks over the emitted artifact and return tier-labeled claims (one per
 * APPLICABLE rule — exactly what the harness scores, surfaced for the user). Reads only; never mutates.
 */
export async function validateArtifact(
  requirements: Requirements,
  bom: BillOfMaterials,
  netlist: Netlist,
  provider: ComponentSearchProvider,
  withheldPowerPins?: ReadonlyArray<{ component: string; pin: string }>,
): Promise<ValidationClaim[]> {
  const parts = await resolveParts(provider, bom, netlist);
  // #22: forward the fail-closed withheld pins so netlist-graph does not read an intentionally-unpowered
  // pin as a floating-pin violation (the reconciliation; any OTHER floating pin still fails).
  const ctx = makeCheckContext({ requirements, bom, netlist, parts, withheldPowerPins });
  return runRules(ctx).map(toClaim);
}
