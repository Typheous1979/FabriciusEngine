// Recommender — the eval target (ADR-0001). A near-pure function of (Requirements, catalog) that
// produces a BillOfMaterials + Netlist. Per ADR-0010 the implementation reasons in prose first and
// only serializes to schema at the end. v1 defines the contract here; a trivial implementation
// arrives in M1 and quality iteration in M3 (governed by the eval harness).

import type { Requirements, BillOfMaterials, Netlist } from '../../shared/models';
import type { ComponentSearchProvider } from '../search/component-search-provider';

/**
 * A tier-labeled validation claim — the validation seam (ADR-0014). Produced by running the shared
 * `src/checks/` rule layer over the emitted artifact. `tier` is a single-member union (`'structural'`)
 * by design, so adding a tier later is a compiler-tracked change. A claim is STRUCTURAL-only and never
 * asserts electrical correctness or safety (ADR-0013 §10; SPEC §4); the UI must render it alongside the
 * standing "unverified suggestion" disclaimer, with text that names the tier checked.
 */
export interface ValidationClaim {
  verifierId: string; // the check id, e.g. "netlist-graph"
  tier: 'structural';
  status: 'satisfied' | 'violated' | 'unknown';
  scope: string; // what was checked / the verdict detail
}

export interface RecommendationResult {
  bom: BillOfMaterials;
  netlist: Netlist;
  claims: ValidationClaim[];
}

export interface Recommender {
  recommend(requirements: Requirements, provider: ComponentSearchProvider): Promise<RecommendationResult>;
}
