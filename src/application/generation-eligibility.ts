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
import {
  resolveAudioHardware,
  resolveConverterClaims,
  resolveHolderPart,
  resolveExactMcuPart,
} from '../modules/recommend/trivial-recommender';
import { assessAudioChain, audioChainEngaged } from '../checks/audio-chain';
import {
  assessPowerChain,
  blockerKey,
  chainVerdictBlockers,
  converterPowerPath,
  powerChainEngaged,
  type PowerBlocker,
} from '../checks/power-chain';
import { numericAttr } from '../checks/attr/attribute-access';
import { requirementsReviewModel } from '../presentation/presentation-model';

/** The RESOLVED power-hardware identities for a SATISFIED chain — what review shows so the person
 *  sees the exact catalog parts their words resolved to. Identities plus the MODELED converter
 *  path (the deterministically-resolved input, e.g. VIN, and its output rail) — from the shared
 *  resolvers and the catalog entry only; never a fabricated or category-guessed part. */
export interface ResolvedPowerHardware {
  converters: { claim: string; mpn: string; manufacturer: string; inputPath: string; toVolts: number }[];
  holder?: { mpn: string; manufacturer: string; cellCount: number };
}

export interface GenerationEligibility {
  eligible: boolean;
  /** Every blocker, structured and deduplicated — requirements-level and catalog-verified alike.
   *  `ownership` says WHO can resolve it: the conversation, the catalog, or the design itself. */
  blockers: PowerBlocker[];
  /** ONLY the catalog-verified additions (absent from the sync review model) — the server merges
   *  these into the review model without duplicating its own conditions (dedup by stable code). */
  catalogBlockers: PowerBlocker[];
  /** Present exactly when the chain is SATISFIED: the resolved converter + holder identities the
   *  recommender would place (single-sourced resolvers — the review can never show different parts). */
  resolvedPower?: ResolvedPowerHardware;
}

export async function assessGenerationEligibility(
  req: Requirements,
  provider: ComponentSearchProvider,
): Promise<GenerationEligibility> {
  // The requirements-decidable blockers — the same structured conditions the review model shows.
  const syncItems = requirementsReviewModel(req).unresolvedItems;
  // Dedup identity for the sync layer is the CODE alone: the review model emits every distinct
  // subject itself (e.g. one line per uncovered rail), so a chain verdict sharing a sync code is
  // always the same root cause restated, never a new condition.
  const syncKeys = new Set(syncItems.map((i) => i.code));

  // The catalog-verified layer: when the chain data is engaged, resolve the board and verify the
  // claims against its modeled capability. An unresolved board or an unmodeled path is a CRITICAL
  // unknown — the claim cannot be verified, so generation is not eligible.
  const catalogBlockers: PowerBlocker[] = [];
  let resolvedPower: ResolvedPowerHardware | undefined;
  // The board resolves ONCE (the shared exported resolver) for whichever layer needs it.
  const needsBoard = powerChainEngaged(req.supply) || audioChainEngaged(req);
  // EXACT identity only for part-specific electrical evidence (operator live review): a
  // family-level fallback would apply some other board's voltage limits to a board the person
  // never named. Unknown identity stays unknown and blocks conversation-resolvably.
  const board = needsBoard ? await resolveExactMcuPart(req, provider) : null;
  let railProven = true;
  if (powerChainEngaged(req.supply)) {
    // Resolve every EXACTLY-NAMED via:'part' converter (the SHARED exact-identity resolver — never a
    // category guess). An unnamed or unresolvable claim stays unknown inside the assessor; nothing
    // is fabricated here.
    const converters = await resolveConverterClaims(req, provider);
    const chain = assessPowerChain(req, board ?? undefined, {
      converterFor: (claim) => (claim.part !== undefined ? converters.get(claim.part) : undefined),
    });
    if (chain.status === 'satisfied' && converters.size > 0) {
      // The satisfied chain's resolved identities — the same resolvers the recommender uses, so the
      // review surface and the eventual placement can never disagree. The converter's displayed
      // input path is its MODELED path (a satisfied via:'part' verdict guarantees one exists) —
      // deterministic catalog data, never an inference from prose.
      const holder = await resolveHolderPart(req, provider);
      const holderCells = holder === null ? undefined : numericAttr(holder, 'cell_count');
      resolvedPower = {
        converters: [...converters.entries()].flatMap(([claim, part]) => {
          const path = converterPowerPath(part);
          return path === undefined
            ? []
            : [
                {
                  claim,
                  mpn: part.mpn,
                  manufacturer: part.manufacturer,
                  inputPath: path.path,
                  toVolts: path.outputRailVolts,
                },
              ];
        }),
        ...(holder !== null && holderCells !== undefined
          ? { holder: { mpn: holder.mpn, manufacturer: holder.manufacturer, cellCount: holderCells } }
          : {}),
      };
    }
    for (const blocker of chainVerdictBlockers(chain)) {
      // Dedup by stable reason code against the sync conditions (the source-range condition is the
      // known overlap); a code the review already carries is one root cause, not a second line.
      if (!syncKeys.has(blocker.code) && !catalogBlockers.some((b) => blockerKey(b) === blockerKey(blocker))) {
        catalogBlockers.push(blocker);
      }
    }
    if (chain.status !== 'satisfied' && catalogBlockers.length === 0 && syncItems.length === 0) {
      // Fail closed even if no individual condition survived deduplication.
      catalogBlockers.push({
        code: 'power-chain-unproven',
        ownership: 'catalog-resolvable',
        message: 'the source-to-rail power chain could not be verified against the catalog',
      });
    }
    railProven = chain.status === 'satisfied';
  }

  // The AUDIO eligibility layer (operator live review, Tests B/C): the same shared resolvers +
  // assessor the recommender uses, so the gate and placement can never disagree. ONLY the
  // assessment's intent-derived BLOCKERS gate here (unsupported capability, forbidden support
  // hardware, the direct-drive violation) — generic catalog gaps stay non-blocking honest
  // omissions on the Design Result. One blocker never hides another: this layer runs regardless
  // of the power verdict, and every distinct root cause survives (dedup is by stable code only).
  if (audioChainEngaged(req)) {
    const { amplifier, speaker, support } = await resolveAudioHardware(req, provider);
    const audio = assessAudioChain(req, {
      mcuPart: board ?? undefined,
      amplifier: amplifier ?? undefined,
      speaker: speaker ?? undefined,
      support,
      railProven,
    });
    for (const blocker of audio.blockers) {
      if (!syncKeys.has(blocker.code) && !catalogBlockers.some((b) => blockerKey(b) === blockerKey(blocker))) {
        catalogBlockers.push(blocker);
      }
    }
  }

  const blockers: PowerBlocker[] = [
    ...syncItems.map((i) => ({
      code: i.code,
      ownership: i.ownership,
      message: i.message,
      ...(i.remediation !== undefined ? { remediation: i.remediation } : {}),
    })),
    ...catalogBlockers,
  ];
  return {
    eligible: blockers.length === 0,
    blockers,
    catalogBlockers,
    ...(resolvedPower !== undefined ? { resolvedPower } : {}),
  };
}
