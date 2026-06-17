// Recommender — the eval target (ADR-0001). A near-pure function of (Requirements, catalog) that
// produces a BillOfMaterials + Netlist. Per ADR-0010 the implementation reasons in prose first and
// only serializes to schema at the end. v1 defines the contract here; a trivial implementation
// arrives in M1 and quality iteration in M3 (governed by the eval harness).

import type { Requirements, BillOfMaterials, Netlist } from '../../shared/models';
import type { ComponentSearchProvider } from '../search/component-search-provider';

export interface RecommendationResult {
  bom: BillOfMaterials;
  netlist: Netlist;
}

export interface Recommender {
  recommend(requirements: Requirements, provider: ComponentSearchProvider): Promise<RecommendationResult>;
}
