// The GENERATION-ELIGIBILITY PREFLIGHT (operator finding: a correctly-captured battery + claimed
// conversion sailed through Requirements Review because claim VERIFICATION only happened inside the
// recommender). ONE shared, deterministic, catalog-backed decision consumed by all three gates:
//
//   - Requirements Review (the server embeds the blockers into the review model's unresolved list);
//   - the web Confirm-and-generate control (disabled by the same blocking review model);
//   - POST /api/generate (recomputes THIS and refuses with the typed `generation-blocked` code).
//
// What it does: resolve the board part EXACTLY as the recommender would (the same exported resolver —
// never a duplicate selection heuristic), run the SAME assessPowerChain the recommender runs, and
// fold the requirements-level review blockers in. What it deliberately does NOT do: construct a BOM,
// a netlist, or any other design artifact — a preflight that quietly generates a hidden design would
// make "blocked" a lie about work already done. The only catalog access is the board lookup.
//
// The recommender's own fail-closed pass stays in place as defence in depth: even a caller that skips
// every gate still gets withheld power ties and a Blocked presentation, never a Ready one.
//
// No board, battery, or transcript is special-cased here; everything flows from the Requirements
// shape, catalog capability attributes, and the shared assessor.

import type { Requirements } from '../shared/models/requirements';
import type { ComponentSearchProvider } from '../modules/search/component-search-provider';
import { resolveMcuPart } from '../modules/recommend/trivial-recommender';
import { assessPowerChain, powerChainEngaged } from '../checks/power-chain';
import { requirementsReviewModel } from '../presentation/presentation-model';

export interface GenerationEligibility {
  eligible: boolean;
  /** Every blocker, novice-readable — requirements-level and catalog-verified alike. */
  blockers: string[];
  /** ONLY the catalog-verified additions (absent from the sync review model) — the server merges
   *  these into the review model's unresolved list without duplicating its own lines. */
  catalogBlockers: string[];
}

export async function assessGenerationEligibility(
  req: Requirements,
  provider: ComponentSearchProvider,
): Promise<GenerationEligibility> {
  // The requirements-decidable blockers — the same lines the review model already shows.
  const syncBlockers = requirementsReviewModel(req).unresolved;

  // The catalog-verified layer: when the chain data is engaged, resolve the board and verify the
  // claims against its modeled capability. An unresolved board or an unmodeled path is a CRITICAL
  // unknown — the claim cannot be verified, so generation is not eligible.
  const catalogBlockers: string[] = [];
  if (powerChainEngaged(req.supply)) {
    const board = await resolveMcuPart(req, provider);
    const chain = assessPowerChain(req, board ?? undefined);
    if (chain.status !== 'satisfied') {
      for (const line of chain.unresolved) {
        if (!syncBlockers.includes(line) && !catalogBlockers.includes(line)) {
          catalogBlockers.push(line);
        }
      }
      if (catalogBlockers.length === 0 && syncBlockers.length === 0) {
        // Fail closed even if no individual line survived deduplication.
        catalogBlockers.push('the source-to-rail power chain could not be verified against the catalog');
      }
    }
  }

  const blockers = [...syncBlockers, ...catalogBlockers];
  return { eligible: blockers.length === 0, blockers, catalogBlockers };
}
