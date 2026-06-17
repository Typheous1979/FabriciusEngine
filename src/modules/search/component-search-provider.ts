// ComponentSearchProvider — the swappable distributor-API adapter contract. Any implementation
// (fixture, future live provider) must satisfy this and the M4 conformance suite. Tests/CI use only
// fixture implementations; live calls never enter CI (ADR-0006).

import type { Part } from '../../shared/models/part';

export interface ComponentSearchProvider {
  search(query: string): Promise<Part[]>;
  getByMpn(mpn: string): Promise<Part | null>;
}
