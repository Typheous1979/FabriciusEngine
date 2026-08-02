// Source→rail power-chain feasibility (the Pico/four-AA live finding) — the SINGLE SOURCE of the
// chain decision, consumed by the recommender's fail-closed net emission, the constraint-battery
// check, and the requirements-review gate, so no surface can independently re-decide it (the
// assessPowerCompat precedent, one level up: that module judges a PART against a rail; this one
// judges whether the RAIL ITSELF is proven to exist).
//
// Doctrine (three-valued, fail-closed, ADR-0013):
//   - a DECLARED rail is never evidence the rail exists;
//   - a DESCRIBED conversion (supply.transitions) is a CLAIM — proof comes only from catalog
//     capability data;
//   - a nominal source voltage may prove `violated` (nominal already exceeds a proven accepted
//     maximum) but NEVER proves `satisfied`;
//   - satisfaction needs an explicit bounded range, or a deterministic range from a supported
//     chemistry + cell count (shared/models/battery-chemistry.ts);
//   - board-intrinsic capability is pin/path-SPECIFIC catalog data; one path's capability is never
//     applied to another, and a capability without evidence does not exist;
//   - the chain verdict is the WORST engaged verdict (violated > unknown > satisfied).
//
// ENGAGEMENT: only the NEW fields (supply.sourceVolts / supply.transitions) engage this assessment.
// Legacy shapes — including #36's rails[] — keep their existing behavior byte-identical; the legacy
// blind spot is the documented #37 single-rail boundary, not a regression. No Pico, PAM8302, or AA
// special case exists here or anywhere downstream: everything flows from schema + catalog attributes.
//
// Structural/decidable only: this asserts nothing about electrical correctness or safety (ADR-0013
// §10; SPEC §4) — it records what is PROVEN, what is IMPOSSIBLE, and what is UNKNOWN.

import type { Requirements, SourceVolts } from '../shared/models/requirements';
import { BATTERY_CELL_RANGES, SUPPORTED_CHEMISTRIES } from '../shared/models/battery-chemistry';
import type { Part } from '../shared/models/part';
import type { CheckStatus } from './types';
import { numericAttr, stringAttr } from './attr/attribute-access';
import { candidateRails, SUPPLY_TOLERANCE_V } from './power-compat';

// ---- source range ----------------------------------------------------------------------------------

export interface ResolvedSourceRange {
  /** True only when BOTH ends are established (explicit min+max, or supported chemistry × count). */
  bounded: boolean;
  minVolts?: number;
  maxVolts?: number;
  nominalVolts?: number;
  /** How the range was established — for reasons/messages. */
  basis: 'explicit-range' | 'chemistry' | 'nominal-only' | 'none';
  detail: string;
}

/** Deterministic source-range resolution. Never invents a bound it was not given or cannot derive. */
export function resolveSourceRange(sv: SourceVolts | undefined): ResolvedSourceRange {
  if (sv === undefined) {
    return { bounded: false, basis: 'none', detail: 'no source voltage information' };
  }
  if (sv.minVolts !== undefined && sv.maxVolts !== undefined && sv.minVolts <= sv.maxVolts) {
    return {
      bounded: true,
      minVolts: sv.minVolts,
      maxVolts: sv.maxVolts,
      nominalVolts: sv.nominalVolts,
      basis: 'explicit-range',
      detail: `stated range ${sv.minVolts}–${sv.maxVolts}V`,
    };
  }
  if (sv.chemistry !== undefined && sv.cellCount !== undefined && sv.cellCount >= 1) {
    const cell = BATTERY_CELL_RANGES[sv.chemistry.trim().toLowerCase()];
    if (cell !== undefined) {
      const minVolts = round2(sv.cellCount * cell.minVolts);
      const maxVolts = round2(sv.cellCount * cell.maxVolts);
      return {
        bounded: true,
        minVolts,
        maxVolts,
        nominalVolts: sv.nominalVolts,
        basis: 'chemistry',
        detail: `${sv.cellCount}× ${sv.chemistry} cells: ${minVolts}–${maxVolts}V`,
      };
    }
    return {
      bounded: false,
      nominalVolts: sv.nominalVolts,
      maxVolts: sv.maxVolts,
      minVolts: sv.minVolts,
      basis: 'none',
      detail: `chemistry "${sv.chemistry}" is not in the supported table (${SUPPORTED_CHEMISTRIES.join(', ')})`,
    };
  }
  if (sv.nominalVolts !== undefined || sv.maxVolts !== undefined || sv.minVolts !== undefined) {
    return {
      bounded: false,
      nominalVolts: sv.nominalVolts,
      maxVolts: sv.maxVolts,
      minVolts: sv.minVolts,
      basis: 'nominal-only',
      detail:
        sv.nominalVolts !== undefined
          ? `nominal ${sv.nominalVolts}V only — fresh cells can exceed a nominal, so this bounds nothing`
          : 'partial voltage information only',
    };
  }
  return { bounded: false, basis: 'none', detail: 'no source voltage information' };
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** The highest voltage this source is KNOWN to reach: stated max, else the stated nominal. */
function knownUpperBound(range: ResolvedSourceRange): number | undefined {
  return range.maxVolts ?? range.nominalVolts;
}

// ---- board power-path capability (catalog data) ----------------------------------------------------

/**
 * A pin/path-specific intrinsic power capability, read from a part's catalog attributes. The
 * convention (documented at the Pico fixture) requires ALL FIVE attributes — including the evidence
 * one — or the part has NO modeled capability and every intrinsic claim against it stays `unknown`:
 *
 *   power_input_path   the exact input pin / named power path (e.g. "VSYS")
 *   power_input_min    accepted input minimum for THAT path (unit-bearing, normalized)
 *   power_input_max    accepted input maximum for THAT path
 *   power_output_rail  the rail the path's onboard regulation produces
 *   power_path_evidence the datasheet citation backing the four values (catalog evidence convention)
 *
 * A flat whole-board voltage range deliberately does NOT qualify: capability is per input path, and
 * one path's range is never borrowed by another (a VBUS claim cannot ride VSYS data).
 */
export interface BoardPowerPath {
  path: string;
  acceptedMinVolts: number;
  acceptedMaxVolts: number;
  outputRailVolts: number;
  evidence: string;
}

export function boardPowerPath(part: Part): BoardPowerPath | undefined {
  const path = stringAttr(part, 'power_input_path');
  const acceptedMinVolts = numericAttr(part, 'power_input_min');
  const acceptedMaxVolts = numericAttr(part, 'power_input_max');
  const outputRailVolts = numericAttr(part, 'power_output_rail');
  const evidence = stringAttr(part, 'power_path_evidence');
  if (
    path === undefined ||
    acceptedMinVolts === undefined ||
    acceptedMaxVolts === undefined ||
    outputRailVolts === undefined ||
    evidence === undefined
  ) {
    return undefined;
  }
  return { path, acceptedMinVolts, acceptedMaxVolts, outputRailVolts, evidence };
}

// ---- the assessment --------------------------------------------------------------------------------

export interface TransitionVerdict {
  /** The rail this verdict is about. */
  toVolts: number;
  /** 'direct' = source supplies the rail with no conversion; otherwise the claim's mechanism. */
  via: 'direct' | 'part' | 'board-intrinsic';
  status: CheckStatus;
  reason: string;
}

export interface PowerChainAssessment {
  /** False on legacy shapes — nothing below applies and no behavior changes. */
  engaged: boolean;
  /** The chain verdict: the WORST engaged verdict. 'satisfied' only when every rail is proven. */
  status: CheckStatus;
  source: ResolvedSourceRange;
  verdicts: TransitionVerdict[];
  /** Novice-readable unresolved lines (empty when satisfied). */
  unresolved: string[];
}

/** Engagement is decided ONLY by the new power-chain fields — never by legacy shapes. */
export function powerChainEngaged(supply: Requirements['supply']): boolean {
  return supply.sourceVolts !== undefined || (supply.transitions?.length ?? 0) > 0;
}

const near = (a: number, b: number): boolean => Math.abs(a - b) <= SUPPLY_TOLERANCE_V;

const WORST_ORDER: CheckStatus[] = ['violated', 'unknown', 'satisfied'];
function worst(statuses: CheckStatus[]): CheckStatus {
  for (const s of WORST_ORDER) {
    if (statuses.includes(s)) return s;
  }
  return 'satisfied';
}

/**
 * Assess the whole source→rail chain. `boardPart` is the design's selected microcontroller board
 * (the only board an intrinsic claim can be about) — absent, every intrinsic claim is `unknown`.
 * Pure and synchronous like every check: resolution happens in the caller.
 */
export function assessPowerChain(req: Requirements, boardPart: Part | undefined): PowerChainAssessment {
  const supply = req.supply;
  if (!powerChainEngaged(supply)) {
    return {
      engaged: false,
      status: 'satisfied',
      source: resolveSourceRange(undefined),
      verdicts: [],
      unresolved: [],
    };
  }

  const source = resolveSourceRange(supply.sourceVolts);
  const rails = candidateRails(supply);
  const transitions = supply.transitions ?? [];
  const verdicts: TransitionVerdict[] = [];

  for (const rail of rails) {
    const claims = transitions.filter((t) => near(t.toVolts, rail));

    // Direct supply: proven only by a bounded range that stays within tolerance of the rail.
    if (
      source.bounded &&
      source.minVolts !== undefined &&
      source.maxVolts !== undefined &&
      source.minVolts >= rail - SUPPLY_TOLERANCE_V &&
      source.maxVolts <= rail + SUPPLY_TOLERANCE_V
    ) {
      verdicts.push({
        toVolts: rail,
        via: 'direct',
        status: 'satisfied',
        reason: `the source (${source.detail}) directly supplies the ${rail}V rail within tolerance`,
      });
      continue;
    }

    if (claims.length === 0) {
      verdicts.push({
        toVolts: rail,
        via: 'direct',
        status: 'unknown',
        reason: `no described or proven path supplies the declared ${rail}V rail — a declared rail is not evidence that it exists`,
      });
      continue;
    }

    for (const claim of claims) {
      if (claim.via === 'part') {
        // v1 has no representable converter hardware (#68): a described converter part is recorded
        // as the claim it is, and can never assess satisfied until a real catalog part proves it.
        verdicts.push({
          toVolts: rail,
          via: 'part',
          status: 'unknown',
          reason: `the described converter${claim.part !== undefined ? ` "${claim.part}"` : ''} is a claim, not a catalog-proven part — power hardware is not yet representable (#68)`,
        });
        continue;
      }

      // board-intrinsic: verify against the board's pin/path-specific catalog capability.
      const capability = boardPart === undefined ? undefined : boardPowerPath(boardPart);
      if (capability === undefined) {
        verdicts.push({
          toVolts: rail,
          via: 'board-intrinsic',
          status: 'unknown',
          reason:
            boardPart === undefined
              ? 'the claimed onboard conversion cannot be verified — no board was selected'
              : `the claimed onboard conversion cannot be verified — ${boardPart.mpn} has no modeled power-input path in the catalog`,
        });
        continue;
      }
      if (!near(capability.outputRailVolts, rail)) {
        verdicts.push({
          toVolts: rail,
          via: 'board-intrinsic',
          status: 'unknown',
          reason: `${boardPart?.mpn ?? 'the board'}'s modeled ${capability.path} path produces ${capability.outputRailVolts}V, not the claimed ${rail}V rail`,
        });
        continue;
      }
      if (claim.inputPath !== undefined && claim.inputPath.toUpperCase() !== capability.path.toUpperCase()) {
        verdicts.push({
          toVolts: rail,
          via: 'board-intrinsic',
          status: 'unknown',
          reason: `the claim names input path "${claim.inputPath}" but only "${capability.path}" is modeled — one path's capability is never applied to another`,
        });
        continue;
      }
      const upper = knownUpperBound(source);
      if (upper !== undefined && upper > capability.acceptedMaxVolts) {
        verdicts.push({
          toVolts: rail,
          via: 'board-intrinsic',
          status: 'violated',
          reason: `the source can reach ${upper}V but ${boardPart?.mpn ?? 'the board'} ${capability.path} accepts at most ${capability.acceptedMaxVolts}V (${capability.evidence})`,
        });
        continue;
      }
      if (!source.bounded || source.minVolts === undefined || source.maxVolts === undefined) {
        verdicts.push({
          toVolts: rail,
          via: 'board-intrinsic',
          status: 'unknown',
          reason: `the source voltage range is not established (${source.detail}) — a nominal voltage alone never proves a conversion`,
        });
        continue;
      }
      if (source.minVolts < capability.acceptedMinVolts) {
        verdicts.push({
          toVolts: rail,
          via: 'board-intrinsic',
          status: 'violated',
          reason: `the source can fall to ${source.minVolts}V, below the ${capability.acceptedMinVolts}V minimum ${capability.path} accepts (${capability.evidence})`,
        });
        continue;
      }
      verdicts.push({
        toVolts: rail,
        via: 'board-intrinsic',
        status: 'satisfied',
        reason: `${boardPart?.mpn ?? 'the board'} ${capability.path} accepts ${capability.acceptedMinVolts}–${capability.acceptedMaxVolts}V (source ${source.minVolts}–${source.maxVolts}V) and produces the ${rail}V rail — ${capability.evidence}`,
      });
    }
  }

  const status = verdicts.length === 0 ? 'unknown' : worst(verdicts.map((v) => v.status));
  const unresolved = buildUnresolved(source, verdicts, supply.source === 'battery');
  return { engaged: true, status, source, verdicts, unresolved };
}

/**
 * The REQUIREMENTS-DECIDABLE unresolved lines for the review gate — no catalog, no parts, pure over
 * the supply shape. Blocks the two critical unknowns a conversation can already answer: an
 * unestablished source range, and a declared rail with no described path at all. A described-but-
 * unverified claim deliberately does NOT block review (verification needs the catalog and happens at
 * generation, where the recommender is defence in depth).
 */
export function powerChainReviewUnresolved(supply: Requirements['supply']): string[] {
  // Blocker 3 (the ESP32/four-AA live finding, second face): a battery-powered design WITH a
  // downstream rail requires a bounded source range EVEN WHEN extraction omitted the new fields
  // entirely — an extraction that drops the discussed chemistry/cell-count/range is INCOMPLETE, and
  // review must block rather than silently proceed. Engagement still gates everything else, so
  // non-battery legacy shapes (USB/mains, the demo, every frozen eval input) are untouched.
  const batteryWithRail = supply.source === 'battery' && candidateRails(supply).length > 0;
  if (!powerChainEngaged(supply) && !batteryWithRail) {
    return [];
  }
  const source = resolveSourceRange(supply.sourceVolts);
  const transitions = supply.transitions ?? [];
  const lines: string[] = [];
  if (!source.bounded) {
    lines.push(
      supply.source === 'battery'
        ? `battery voltage range not established (${source.detail}) — state the chemistry and cell count, or a measured minimum–maximum range`
        : `source voltage range not established (${source.detail}) — state a minimum–maximum range`,
    );
  }
  // Per-rail coverage is judged only when the chain data is ENGAGED — for an omitted-extraction
  // battery shape the range line above is the honest, sufficient block (the rails cannot be judged
  // against a source nobody captured).
  if (powerChainEngaged(supply)) {
    for (const rail of candidateRails(supply)) {
      const covered =
        transitions.some((t) => near(t.toVolts, rail)) ||
        (source.bounded &&
          source.minVolts !== undefined &&
          source.maxVolts !== undefined &&
          source.minVolts >= rail - SUPPLY_TOLERANCE_V &&
          source.maxVolts <= rail + SUPPLY_TOLERANCE_V);
      if (!covered) {
        lines.push(`no described path supplies the declared ${rail}V rail — how does the source become ${rail}V?`);
      }
    }
  }
  return lines;
}

function buildUnresolved(
  source: ResolvedSourceRange,
  verdicts: TransitionVerdict[],
  battery: boolean,
): string[] {
  const lines: string[] = [];
  if (!source.bounded) {
    lines.push(
      battery
        ? `the battery's voltage range is not established (${source.detail})`
        : `the source voltage range is not established (${source.detail})`,
    );
  }
  for (const v of verdicts) {
    if (v.status !== 'satisfied') {
      lines.push(v.reason);
    }
  }
  return lines;
}
