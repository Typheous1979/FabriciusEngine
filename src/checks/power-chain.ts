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

import type { DirectInputClaim, Requirements, SourceVolts } from '../shared/models/requirements';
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

/** A CONVERTER part's modeled power path: the board convention PLUS an explicit output path — a
 *  discrete regulator must name where the regulated rail leaves it (VOUT), not just what it makes. */
export interface ConverterPowerPath extends BoardPowerPath {
  outputPath: string;
}

export function converterPowerPath(part: Part): ConverterPowerPath | undefined {
  const base = boardPowerPath(part);
  const outputPath = stringAttr(part, 'power_output_path');
  if (base === undefined || outputPath === undefined) {
    return undefined;
  }
  return { ...base, outputPath };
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

/**
 * WHO can resolve a blocker (final operator review — remediation must never point at the wrong
 * party): the CONVERSATION (missing user facts), the CATALOG (evidence absent/incomplete — more
 * conversation can never verify catalog data), or the DESIGN itself (evidence PROVES the arrangement
 * invalid — it must change).
 */
export type BlockerOwnership = 'conversation-resolvable' | 'catalog-resolvable' | 'design-incompatible';

/** A structured unresolved condition: `code` is the STABLE reason identity used for deduplication
 *  (one root cause renders once); `subject` keeps DISTINCT conditions distinct (two unproven rails
 *  never collapse just because their wording overlaps). */
export interface PowerBlocker {
  code: string;
  ownership: BlockerOwnership;
  message: string;
  subject?: string;
  /** Condition-specific remediation wording; absent, the ownership-default remediation applies
   *  (presentation-model REMEDIATION_BY_OWNERSHIP). Added for the audio blockers, whose default
   *  power-flavored wording would misdirect (e.g. "allow an amplifier stage" vs "a different
   *  conversion approach"). */
  remediation?: string;
}

export const blockerKey = (b: PowerBlocker): string => `${b.code}|${b.subject ?? ''}`;

export interface TransitionVerdict {
  /** The rail this verdict is about. */
  toVolts: number;
  /** 'direct' = source supplies the rail with no conversion; otherwise the claim's mechanism. */
  via: 'direct' | 'part' | 'board-intrinsic';
  status: CheckStatus;
  reason: string;
  /** Stable reason code + ownership for the non-satisfied classes (set by the assessor, which is the
   *  only place that knows WHY). Absent on satisfied verdicts. */
  code?: string;
  ownership?: BlockerOwnership;
  /** Condition-specific remediation; absent, the ownership default applies. */
  remediation?: string;
}

/**
 * The verdict on a DIRECT source-to-input claim (operator live review of PR #93). Deliberately
 * railless: a direct connection produces no destination rail, so there is no `toVolts` here to
 * fabricate. Judged ONLY against the resolved board's modeled input path — no board is
 * special-cased, and an unmodeled path is a catalog gap, never an assumed onboard conversion.
 */
export interface DirectInputVerdict {
  /** The input path the person named, verbatim. */
  inputPath: string;
  status: CheckStatus;
  reason: string;
  code: string;
  ownership: BlockerOwnership;
  remediation?: string;
}

export interface PowerChainAssessment {
  /** False on legacy shapes — nothing below applies and no behavior changes. */
  engaged: boolean;
  /** The chain verdict: the WORST engaged verdict. 'satisfied' only when every rail is proven. */
  status: CheckStatus;
  source: ResolvedSourceRange;
  verdicts: TransitionVerdict[];
  /** Present exactly when the supply carries a DIRECT source-to-input claim. */
  directInput?: DirectInputVerdict;
  /** Novice-readable unresolved lines (empty when satisfied). */
  unresolved: string[];
}

/**
 * Judge a DIRECT source-to-input claim. Three deterministic cases, in order (the operator's
 * ownership rules): no board resolved => the CONVERSATION can fix it; a resolved board with no
 * modeled input path => the CATALOG lacks the evidence; a modeled path => compare the complete
 * source range against the accepted input range. Nothing about a rail is asserted anywhere.
 */
export function assessDirectInput(
  claim: DirectInputClaim,
  boardPart: Part | undefined,
  source: ResolvedSourceRange,
  boardLabel: string,
): DirectInputVerdict {
  const base = { inputPath: claim.inputPath };
  if (boardPart === undefined) {
    return {
      ...base,
      status: 'unknown',
      reason: `the direct connection to ${claim.inputPath} cannot be verified — the exact board is not known, so its accepted input range cannot be checked`,
      code: 'board-identity-unknown',
      ownership: 'conversation-resolvable',
      remediation:
        'Return to the conversation and give the board\'s manufacturer and model/part number (for example "Espressif ESP32-WROOM-32").',
    };
  }
  const capability = boardPowerPath(boardPart);
  if (capability === undefined) {
    return {
      ...base,
      status: 'unknown',
      reason: `the direct connection to ${claim.inputPath} cannot be verified — the catalog has no modeled power-input path for ${boardPart.mpn}, so its accepted input range is unknown`,
      code: 'board-input-path-unmodeled',
      ownership: 'catalog-resolvable',
    };
  }
  if (claim.inputPath.toUpperCase() !== capability.path.toUpperCase()) {
    return {
      ...base,
      status: 'unknown',
      reason: `the claim names input path "${claim.inputPath}" but only "${capability.path}" is modeled for ${boardPart.mpn} — one path's capability is never applied to another`,
      code: 'board-power-path-borrowed',
      ownership: 'catalog-resolvable',
    };
  }
  const upper = knownUpperBound(source);
  if (upper !== undefined && upper > capability.acceptedMaxVolts) {
    return {
      ...base,
      status: 'violated',
      reason: `the source can reach ${upper}V but ${boardPart.mpn} ${capability.path} accepts at most ${capability.acceptedMaxVolts}V (${capability.evidence})`,
      code: 'direct-input-range-violated',
      ownership: 'design-incompatible',
    };
  }
  if (!source.bounded || source.minVolts === undefined || source.maxVolts === undefined) {
    return {
      ...base,
      status: 'unknown',
      reason: `the source voltage range is not established (${source.detail}) — a nominal voltage alone never proves a direct connection is safe`,
      code: 'source-range-unbounded',
      ownership: 'conversation-resolvable',
    };
  }
  if (source.minVolts < capability.acceptedMinVolts) {
    return {
      ...base,
      status: 'violated',
      reason: `the source can fall to ${source.minVolts}V, below the ${capability.acceptedMinVolts}V minimum ${capability.path} accepts (${capability.evidence})`,
      code: 'direct-input-range-violated',
      ownership: 'design-incompatible',
    };
  }
  return {
    ...base,
    status: 'satisfied',
    reason: `${boardLabel} ${capability.path} accepts ${capability.acceptedMinVolts}–${capability.acceptedMaxVolts}V and the source is ${source.minVolts}–${source.maxVolts}V — ${capability.evidence}`,
    code: 'direct-input-satisfied',
    ownership: 'design-incompatible',
  };
}

/** Engagement is decided ONLY by the new power-chain fields — never by legacy shapes. */
export function powerChainEngaged(supply: Requirements['supply']): boolean {
  return (
    supply.sourceVolts !== undefined ||
    (supply.transitions?.length ?? 0) > 0 ||
    supply.directInput !== undefined
  );
}

const near = (a: number, b: number): boolean => Math.abs(a - b) <= SUPPLY_TOLERANCE_V;

const WORST_ORDER: CheckStatus[] = ['violated', 'unknown', 'satisfied'];
function worst(statuses: CheckStatus[]): CheckStatus {
  for (const s of WORST_ORDER) {
    if (statuses.includes(s)) return s;
  }
  return 'satisfied';
}

export interface PowerChainOptions {
  /** Resolve a `via:'part'` claim's EXACT named catalog part (claim.part → an exact-mpn lookup done
   *  by the caller). Never a category guess: `satisfied` requires the exact part. Absent, every part
   *  claim stays `unknown`. */
  converterFor?: (claim: { part?: string; inputPath?: string; toVolts: number }) => Part | undefined;
}

/**
 * Assess the whole source→rail chain. `boardPart` is the design's selected microcontroller board
 * (the only board an intrinsic claim can be about) — absent, every intrinsic claim is `unknown`.
 * Pure and synchronous like every check: resolution happens in the caller.
 */
export function assessPowerChain(
  req: Requirements,
  boardPart: Part | undefined,
  opts: PowerChainOptions = {},
): PowerChainAssessment {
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
      // A DIRECT source-to-input claim IS the described way this board is fed: its own verdict
      // (below) carries the truth, so re-reporting the rail as undescribed would double-count one
      // root cause — and would name a destination rail the person never requested.
      if (supply.directInput !== undefined) {
        continue;
      }
      verdicts.push({
        toVolts: rail,
        via: 'direct',
        status: 'unknown',
        reason: `no described or proven path supplies the declared ${rail}V rail — a declared rail is not evidence that it exists`,
        code: 'rail-path-undescribed',
        ownership: 'conversation-resolvable',
      });
      continue;
    }

    for (const claim of claims) {
      if (claim.via === 'part') {
        // The via:'part' arm (#68 slice 1): a described converter is verified against its EXACTLY
        // NAMED catalog part — modeled input/output paths, bounded accepted range, and evidence all
        // required. No name, no resolution, or incomplete modeling => unknown (the claim stays a
        // claim). Proven range or output incompatibility => violated. Never a category guess, never
        // a fabricated converter.
        if (claim.part === undefined) {
          verdicts.push({
            toVolts: rail,
            via: 'part',
            status: 'unknown',
            reason: 'the described converter is a claim with no exact catalog part named — power conversion cannot be verified without one',
            code: 'converter-part-unproven',
            ownership: 'catalog-resolvable',
          });
          continue;
        }
        const converter = opts.converterFor?.(claim);
        if (converter === undefined) {
          verdicts.push({
            toVolts: rail,
            via: 'part',
            status: 'unknown',
            reason: `the described converter "${claim.part}" does not resolve to an exact catalog part — it remains an unverified claim`,
            code: 'converter-part-unproven',
            ownership: 'catalog-resolvable',
          });
          continue;
        }
        const path = converterPowerPath(converter);
        if (path === undefined) {
          verdicts.push({
            toVolts: rail,
            via: 'part',
            status: 'unknown',
            reason: `${converter.mpn} has no fully modeled power path in the catalog (named input and output paths, a bounded accepted range, and evidence are all required)`,
            code: 'converter-path-unmodeled',
            ownership: 'catalog-resolvable',
          });
          continue;
        }
        if (claim.inputPath !== undefined && claim.inputPath.toUpperCase() !== path.path.toUpperCase()) {
          verdicts.push({
            toVolts: rail,
            via: 'part',
            status: 'unknown',
            reason: `the claim names input path "${claim.inputPath}" but ${converter.mpn}'s modeled input path is "${path.path}" — one path's capability is never applied to another`,
            code: 'converter-path-borrowed',
            ownership: 'catalog-resolvable',
          });
          continue;
        }
        if (!near(path.outputRailVolts, rail)) {
          verdicts.push({
            toVolts: rail,
            via: 'part',
            status: 'violated',
            reason: `${converter.mpn} produces a fixed ${path.outputRailVolts}V output at ${path.outputPath}, not the claimed ${rail}V rail — proven output incompatibility (${path.evidence})`,
            code: 'transition-output-mismatch',
            ownership: 'design-incompatible',
          });
          continue;
        }
        const upperBound = knownUpperBound(source);
        if (upperBound !== undefined && upperBound > path.acceptedMaxVolts) {
          verdicts.push({
            toVolts: rail,
            via: 'part',
            status: 'violated',
            reason: `the source can reach ${upperBound}V but ${converter.mpn} ${path.path} accepts at most ${path.acceptedMaxVolts}V (${path.evidence})`,
            code: 'transition-range-violated',
            ownership: 'design-incompatible',
          });
          continue;
        }
        if (!source.bounded || source.minVolts === undefined || source.maxVolts === undefined) {
          verdicts.push({
            toVolts: rail,
            via: 'part',
            status: 'unknown',
            reason: `the source voltage range is not established (${source.detail}) — a nominal voltage alone never proves a conversion`,
            code: 'source-range-unbounded',
            ownership: 'conversation-resolvable',
          });
          continue;
        }
        if (source.minVolts < path.acceptedMinVolts) {
          verdicts.push({
            toVolts: rail,
            via: 'part',
            status: 'violated',
            reason: `the source can fall to ${source.minVolts}V, below the ${path.acceptedMinVolts}V minimum ${converter.mpn} ${path.path} accepts (${path.evidence})`,
            code: 'transition-range-violated',
            ownership: 'design-incompatible',
          });
          continue;
        }
        verdicts.push({
          toVolts: rail,
          via: 'part',
          status: 'satisfied',
          reason: `${converter.mpn} ${path.path} accepts ${path.acceptedMinVolts}-${path.acceptedMaxVolts}V (source ${source.minVolts}-${source.maxVolts}V) and produces the ${rail}V rail at ${path.outputPath} — ${path.evidence}`,
        });
        continue;
      }

      // board-intrinsic: verify against the board's pin/path-specific catalog capability.
      const capability = boardPart === undefined ? undefined : boardPowerPath(boardPart);
      if (capability === undefined) {
        // Two DIFFERENT root causes, and the person can only act on one of them (operator
        // correction after the exact-board deadlock): an unnamed/unresolved board is
        // CONVERSATION-resolvable — they can type the manufacturer and model — while a resolved
        // board with no modeled input path is a catalog gap they cannot fix by talking. Both stay
        // blocking; only the ownership and the remediation the review offers differ.
        verdicts.push(
          boardPart === undefined
            ? {
                toVolts: rail,
                via: 'board-intrinsic',
                status: 'unknown',
                reason:
                  'the claimed onboard conversion cannot be verified — the exact board is not known, so its input limits cannot be checked',
                code: 'board-identity-unknown',
                ownership: 'conversation-resolvable',
                remediation:
                  'Return to the conversation and give the board\'s manufacturer and model/part number (for example "Espressif ESP32-WROOM-32").',
              }
            : {
                toVolts: rail,
                via: 'board-intrinsic',
                status: 'unknown',
                reason: `the claimed onboard conversion cannot be verified — ${boardPart.mpn} has no modeled power-input path in the catalog`,
                code: 'board-power-path-unmodeled',
                ownership: 'catalog-resolvable',
              },
        );
        continue;
      }
      if (!near(capability.outputRailVolts, rail)) {
        verdicts.push({
          toVolts: rail,
          via: 'board-intrinsic',
          status: 'unknown',
          reason: `${boardPart?.mpn ?? 'the board'}'s modeled ${capability.path} path produces ${capability.outputRailVolts}V, not the claimed ${rail}V rail`,
          code: 'board-power-path-output-mismatch',
          ownership: 'catalog-resolvable',
        });
        continue;
      }
      if (claim.inputPath !== undefined && claim.inputPath.toUpperCase() !== capability.path.toUpperCase()) {
        verdicts.push({
          toVolts: rail,
          via: 'board-intrinsic',
          status: 'unknown',
          reason: `the claim names input path "${claim.inputPath}" but only "${capability.path}" is modeled — one path's capability is never applied to another`,
          code: 'board-power-path-borrowed',
          ownership: 'catalog-resolvable',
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
          code: 'transition-range-violated',
          ownership: 'design-incompatible',
        });
        continue;
      }
      if (!source.bounded || source.minVolts === undefined || source.maxVolts === undefined) {
        verdicts.push({
          toVolts: rail,
          via: 'board-intrinsic',
          status: 'unknown',
          reason: `the source voltage range is not established (${source.detail}) — a nominal voltage alone never proves a conversion`,
          code: 'source-range-unbounded',
          ownership: 'conversation-resolvable',
        });
        continue;
      }
      if (source.minVolts < capability.acceptedMinVolts) {
        verdicts.push({
          toVolts: rail,
          via: 'board-intrinsic',
          status: 'violated',
          reason: `the source can fall to ${source.minVolts}V, below the ${capability.acceptedMinVolts}V minimum ${capability.path} accepts (${capability.evidence})`,
          code: 'transition-range-violated',
          ownership: 'design-incompatible',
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

  // The DIRECT source-to-input claim, judged railless and folded into the worst-verdict rule.
  const directInput =
    supply.directInput === undefined
      ? undefined
      : assessDirectInput(
          supply.directInput,
          boardPart,
          source,
          boardPart?.mpn ?? 'the board',
        );

  const statuses = [...verdicts.map((v) => v.status), ...(directInput ? [directInput.status] : [])];
  const status = statuses.length === 0 ? 'unknown' : worst(statuses);
  const unresolved = buildUnresolved(source, verdicts, supply.source === 'battery');
  if (directInput !== undefined && directInput.status !== 'satisfied') {
    unresolved.push(directInput.reason);
  }
  return {
    engaged: true,
    status,
    source,
    verdicts,
    ...(directInput !== undefined ? { directInput } : {}),
    unresolved,
  };
}

/**
 * The REQUIREMENTS-DECIDABLE unresolved lines for the review gate — no catalog, no parts, pure over
 * the supply shape. Blocks the two critical unknowns a conversation can already answer: an
 * unestablished source range, and a declared rail with no described path at all. A described-but-
 * unverified claim deliberately does NOT block review (verification needs the catalog and happens at
 * generation, where the recommender is defence in depth).
 */
/** Structured version of the review-time rules — same conditions, now carrying code + ownership. */
export function powerChainReviewBlockers(supply: Requirements['supply']): PowerBlocker[] {
  const batteryWithRail = supply.source === 'battery' && candidateRails(supply).length > 0;
  if (!powerChainEngaged(supply) && !batteryWithRail) {
    return [];
  }
  const source = resolveSourceRange(supply.sourceVolts);
  const transitions = supply.transitions ?? [];
  const out: PowerBlocker[] = [];
  if (!source.bounded) {
    out.push({
      code: 'source-range-unbounded',
      ownership: 'conversation-resolvable',
      message:
        supply.source === 'battery'
          ? `battery voltage range not established (${source.detail}) — state the chemistry and cell count, or a measured minimum–maximum range`
          : `source voltage range not established (${source.detail}) — state a minimum–maximum range`,
    });
  }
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
        out.push({
          code: 'rail-path-undescribed',
          ownership: 'conversation-resolvable',
          subject: `${rail}V rail`,
          message: `no described path supplies the declared ${rail}V rail — how does the source become ${rail}V?`,
        });
      }
    }
  }
  return out;
}

/** The CATALOG-verified layer as structured blockers: every non-satisfied chain verdict, keyed for
 *  deduplication against the review-time lines (one root cause renders once; distinct rails stay
 *  distinct via `subject`). */
export function chainVerdictBlockers(chain: PowerChainAssessment): PowerBlocker[] {
  if (!chain.engaged || chain.status === 'satisfied') {
    return [];
  }
  const out: PowerBlocker[] = [];
  for (const v of chain.verdicts) {
    if (v.status === 'satisfied') continue;
    const blocker: PowerBlocker = {
      code: v.code ?? 'power-chain-unproven',
      ownership: v.ownership ?? 'catalog-resolvable',
      message: v.reason,
      subject: `${v.toVolts}V rail`,
      ...(v.remediation !== undefined ? { remediation: v.remediation } : {}),
    };
    // The source-range condition is rail-independent — one root cause, no per-rail subject.
    if (blocker.code === 'source-range-unbounded') delete blocker.subject;
    if (!out.some((b) => blockerKey(b) === blockerKey(blocker))) {
      out.push(blocker);
    }
  }
  // The direct source-to-input verdict carries its own blocker — railless, so its subject names
  // the input path rather than a rail that does not exist.
  const di = chain.directInput;
  if (di !== undefined && di.status !== 'satisfied') {
    const blocker: PowerBlocker = {
      code: di.code,
      ownership: di.ownership,
      message: di.reason,
      subject: `${di.inputPath} direct input`,
      ...(di.remediation !== undefined ? { remediation: di.remediation } : {}),
    };
    if (!out.some((b) => blockerKey(b) === blockerKey(blocker))) {
      out.push(blocker);
    }
  }
  return out;
}

export function powerChainReviewUnresolved(supply: Requirements['supply']): string[] {
  return powerChainReviewBlockers(supply).map((b) => b.message);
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
