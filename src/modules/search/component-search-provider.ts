// ComponentSearchProvider — the swappable distributor-API adapter contract. Any implementation
// (fixture, future live provider) must satisfy this and the M4 conformance suite. Tests/CI use only
// fixture implementations; live calls never enter CI (ADR-0006).

import type { Part } from '../../shared/models/part';
import type { PartCategory } from '../../shared/models/part-category';

export interface ComponentSearchProvider {
  search(query: string): Promise<Part[]>;
  getByMpn(mpn: string): Promise<Part | null>;
  /**
   * Structured category query (M4 / ADR-0014): the parts whose CONTROLLED category equals `category`,
   * by normalizing each Part's free-text `category` through the PartCategory vocabulary — an EXACT enum
   * match, NOT a substring match on the raw category string. This is the capability that lets selection
   * be driven by the controlled vocabulary instead of free-text (catalog-driven selection, M5).
   */
  searchByCategory(category: PartCategory): Promise<Part[]>;
}
